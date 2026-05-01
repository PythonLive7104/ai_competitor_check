import logging

from django.conf import settings
from django.shortcuts import get_object_or_404
from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle
from rest_framework.views import APIView

from competitors.models import Competitor, Snapshot
from competitors.services import fetch_homepage_plaintext

from .services import build_company_coach_advice, build_positioning_comparison_document, build_report_document

logger = logging.getLogger(__name__)


def _normalize_website_url(url: str) -> str:
    u = (url or "").strip()
    if not u:
        return ""
    if "://" not in u:
        return "https://" + u.lstrip("/")
    return u


class AIThrottle(UserRateThrottle):
    scope = "ai"


class AiStatusView(APIView):
    """Whether OpenAI is configured (never exposes the API key)."""

    def get(self, request):
        key = getattr(settings, "OPENAI_API_KEY", None)
        model = getattr(settings, "OPENAI_MODEL", "gpt-4o-mini")
        return Response(
            {
                "openai_configured": bool(key),
                "openai_model": model if key else None,
            }
        )


class GenerateReportRequestSerializer(serializers.Serializer):
    competitor_id = serializers.IntegerField()
    snapshot_id = serializers.IntegerField()
    previous_snapshot_id = serializers.IntegerField(required=False, allow_null=True)
    report_type = serializers.ChoiceField(choices=["weekly", "change", "strategy"])
    tone = serializers.ChoiceField(choices=["formal", "analytical", "executive"])
    use_openai = serializers.BooleanField(required=False, default=True)


class GenerateReportView(APIView):
    throttle_classes = (AIThrottle,)

    def post(self, request):
        ser = GenerateReportRequestSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        data = ser.validated_data
        competitor = get_object_or_404(
            Competitor.objects.filter(user=request.user),
            pk=data["competitor_id"],
        )
        snapshot = get_object_or_404(
            Snapshot.objects.filter(competitor=competitor),
            pk=data["snapshot_id"],
        )
        prev_text = None
        prev_id = data.get("previous_snapshot_id")
        if prev_id:
            prev = get_object_or_404(
                Snapshot.objects.filter(competitor=competitor),
                pk=prev_id,
            )
            prev_text = prev.content
        use_openai = data.get("use_openai", True)
        doc, openai_used = build_report_document(
            competitor_name=competitor.name,
            snapshot_text=snapshot.content,
            previous_snapshot_text=prev_text,
            report_type=data["report_type"],
            tone=data["tone"],
            use_openai=use_openai,
        )
        return Response(
            {
                "content": doc,
                "openai_used": openai_used,
            },
            status=status.HTTP_200_OK,
        )


class CompanyCoachRequestSerializer(serializers.Serializer):
    """Optional override: use this URL for this request only (otherwise profile field)."""

    website_url = serializers.CharField(required=False, allow_blank=True, max_length=2048)


class CompanyCoachView(APIView):
    """
    Scrape the authenticated user's company_website_url and compare (via OpenAI)
    against stored competitor homepage captures.
    """

    throttle_classes = (AIThrottle,)

    def post(self, request):
        user = request.user
        ser_in = CompanyCoachRequestSerializer(data=request.data)
        ser_in.is_valid(raise_exception=True)
        from_profile = (getattr(user, "company_website_url", None) or "").strip()
        from_body = (ser_in.validated_data.get("website_url") or "").strip()
        raw_url = _normalize_website_url(from_body or from_profile)
        if not raw_url:
            return Response(
                {"detail": "Add your company website URL on the Dashboard first."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        sk = getattr(settings, "OPENAI_API_KEY", None)
        if isinstance(sk, str):
            sk = sk.strip() or None
        if not sk:
            return Response(
                {"detail": "OPENAI_API_KEY is not configured on the server."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        try:
            company_text = fetch_homepage_plaintext(raw_url)
        except Exception as exc:
            logger.warning("Company coach: scrape failed user=%s: %s", user.pk, exc)
            return Response(
                {
                    "detail": "Could not scrape your website. Check the URL is public and reachable, then try again."
                },
                status=status.HTTP_502_BAD_GATEWAY,
            )

        qs = Competitor.objects.filter(user=user).order_by("name")
        competitor_count = qs.count()
        parts: list[str] = []
        for c in qs[:15]:
            snap = Snapshot.objects.filter(competitor=c).order_by("-created_at").first()
            excerpt = (snap.content[:2800] if snap and snap.content else "").strip()
            parts.append(
                f"--- {c.name} | {c.website_url} ---\n"
                f"{excerpt or '(no snapshot yet — scrape this competitor on the Competitors page)'}\n"
            )
        comp_ctx = "\n".join(parts)

        label = (user.display_name or user.email or "Your company").strip()
        try:
            advice = build_company_coach_advice(
                company_label=label,
                company_site_text=company_text,
                competitor_context=comp_ctx,
            )
        except ValueError as e:
            return Response({"detail": str(e)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        except Exception:
            logger.exception("Company coach: OpenAI error user=%s", user.pk)
            return Response(
                {"detail": "AI request failed. Check OpenAI key, billing, and model access in server logs."},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        return Response(
            {
                "advice": advice,
                "your_site_chars": len(company_text),
                "competitors_considered": competitor_count,
                "openai_model": getattr(settings, "OPENAI_MODEL", "gpt-4o-mini"),
            },
            status=status.HTTP_200_OK,
        )


class PositioningComparisonReportRequestSerializer(serializers.Serializer):
    """Uses this report's competitor plus your site (profile or body override)."""

    competitor_id = serializers.IntegerField()
    website_url = serializers.CharField(required=False, allow_blank=True, max_length=2048)


class PositioningComparisonReportView(APIView):
    """
    Return a TipTap JSON document comparing the authenticated user's website copy
    to one competitor's latest homepage snapshot (report-style sections).
    """

    throttle_classes = (AIThrottle,)

    def post(self, request):
        ser_in = PositioningComparisonReportRequestSerializer(data=request.data)
        ser_in.is_valid(raise_exception=True)
        user = request.user
        competitor = get_object_or_404(
            Competitor.objects.filter(user=user),
            pk=ser_in.validated_data["competitor_id"],
        )
        snap = Snapshot.objects.filter(competitor=competitor).order_by("-created_at").first()
        snapshot_text = (snap.content if snap and snap.content else "") or ""

        from_profile = (getattr(user, "company_website_url", None) or "").strip()
        from_body = (ser_in.validated_data.get("website_url") or "").strip()
        raw_url = _normalize_website_url(from_body or from_profile)
        if not raw_url:
            return Response(
                {
                    "detail": "Add your company website URL on the Dashboard first, or pass website_url in the request body.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        sk = getattr(settings, "OPENAI_API_KEY", None)
        if isinstance(sk, str):
            sk = sk.strip() or None
        if not sk:
            return Response(
                {"detail": "OPENAI_API_KEY is not configured on the server."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        try:
            company_text = fetch_homepage_plaintext(raw_url)
        except Exception as exc:
            logger.warning("Comparison report: scrape failed user=%s: %s", user.pk, exc)
            return Response(
                {
                    "detail": "Could not scrape your website. Check the URL is public and reachable, then try again.",
                },
                status=status.HTTP_502_BAD_GATEWAY,
            )

        label = (user.display_name or user.email or "Your company").strip()
        model = getattr(settings, "OPENAI_MODEL", "gpt-4o-mini")
        try:
            doc = build_positioning_comparison_document(
                api_key=sk,
                model=model,
                competitor_name=competitor.name,
                competitor_snapshot_text=snapshot_text,
                company_label=label,
                company_site_text=company_text,
            )
        except Exception:
            logger.exception("Comparison report: OpenAI error user=%s", user.pk)
            return Response(
                {"detail": "AI request failed. Check OpenAI key, billing, and model access in server logs."},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        return Response(
            {
                "content": doc,
                "openai_model": model,
                "your_site_chars": len(company_text),
                "competitor_snapshot_chars": len(snapshot_text),
                "competitor_name": competitor.name,
            },
            status=status.HTTP_200_OK,
        )
