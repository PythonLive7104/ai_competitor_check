import html
import json
import re

from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.template.loader import render_to_string
from django.utils import timezone
from rest_framework import generics, status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Report, ReportVersion
from .serializers import (
    ReportPublicSerializer,
    ReportSerializer,
    ReportVersionCreateSerializer,
    ReportVersionSerializer,
    ReportWriteSerializer,
)


def _tiptap_to_plain_text(node) -> str:
    if not node:
        return ""
    ntype = node.get("type")
    if ntype == "text":
        return node.get("text") or ""
    parts = []
    for ch in node.get("content") or []:
        parts.append(_tiptap_to_plain_text(ch))
    sep = "\n" if ntype in ("paragraph", "heading", "bulletList", "orderedList") else ""
    return sep.join(parts)


class ReportListCreateView(generics.ListCreateAPIView):
    serializer_class = ReportSerializer

    def get_queryset(self):
        qs = Report.objects.filter(user=self.request.user).select_related("competitor")
        cid = self.request.query_params.get("competitor")
        if cid:
            qs = qs.filter(competitor_id=cid)
        q = self.request.query_params.get("search")
        if q:
            qs = qs.filter(title__icontains=q)
        from_date = self.request.query_params.get("from")
        if from_date:
            qs = qs.filter(updated_at__date__gte=from_date)
        return qs.order_by("-updated_at")

    def get_serializer_class(self):
        if self.request.method == "POST":
            return ReportWriteSerializer
        return ReportSerializer

    def create(self, request, *args, **kwargs):
        ser = self.get_serializer(data=request.data)
        ser.is_valid(raise_exception=True)
        self.perform_create(ser)
        return Response(ReportSerializer(ser.instance).data, status=status.HTTP_201_CREATED)

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)


class ReportDetailView(generics.RetrieveUpdateDestroyAPIView):
    def get_queryset(self):
        return Report.objects.filter(user=self.request.user).prefetch_related("versions")

    def get_serializer_class(self):
        if self.request.method in ("PUT", "PATCH"):
            return ReportWriteSerializer
        return ReportSerializer


class ReportVersionListCreateView(generics.ListCreateAPIView):
    serializer_class = ReportVersionSerializer

    def get_report(self):
        return get_object_or_404(Report.objects.filter(user=self.request.user), pk=self.kwargs["report_pk"])

    def get_queryset(self):
        return ReportVersion.objects.filter(report=self.get_report())

    def get_serializer_class(self):
        if self.request.method == "POST":
            return ReportVersionCreateSerializer
        return ReportVersionSerializer

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        ctx["report"] = self.get_report()
        return ctx


class ReportExportPdfView(APIView):
    def get(self, request, pk):
        report = get_object_or_404(Report.objects.filter(user=request.user), pk=pk)
        plain = _tiptap_to_plain_text(report.content) if isinstance(report.content, dict) else json.dumps(report.content)
        html_body = render_to_string(
            "reports/export.html",
            {
                "title": html.escape(report.title),
                "body_text": html.escape(plain),
                "generated": timezone.now().strftime("%Y-%m-%d %H:%M UTC"),
            },
        )
        try:
            from weasyprint import HTML  # type: ignore

            pdf = HTML(string=html_body).write_pdf()
            resp = HttpResponse(pdf, content_type="application/pdf")
            safe = re.sub(r"[^a-zA-Z0-9_-]+", "_", report.title)[:80]
            resp["Content-Disposition"] = f'attachment; filename="{safe}.pdf"'
            return resp
        except Exception:
            resp = HttpResponse(html_body, content_type="text/html")
            resp["Content-Disposition"] = 'inline; filename="report_export.html"'
            return resp


class PublicShareReportView(APIView):
    permission_classes = (AllowAny,)

    def get(self, request, public_id):
        report = get_object_or_404(Report, public_id=public_id)
        return Response(ReportPublicSerializer(report).data)
