import logging

from django.shortcuts import get_object_or_404
from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from .change_detection import compare_snapshots
from .models import Competitor, Snapshot
from .serializers import (
    CompetitorCreateSerializer,
    CompetitorSerializer,
    SnapshotRefreshSerializer,
    SnapshotSerializer,
)

logger = logging.getLogger(__name__)


class CompetitorListCreateView(generics.ListCreateAPIView):
    def get_queryset(self):
        return Competitor.objects.filter(user=self.request.user).prefetch_related("snapshots")

    def get_serializer_class(self):
        if self.request.method == "POST":
            return CompetitorCreateSerializer
        return CompetitorSerializer

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        self.perform_create(serializer)
        instance = serializer.instance
        instance = Competitor.objects.prefetch_related("snapshots").get(pk=instance.pk)
        out = CompetitorSerializer(instance, context=self.get_serializer_context())
        return Response(out.data, status=status.HTTP_201_CREATED)


class CompetitorDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = CompetitorSerializer

    def get_queryset(self):
        return Competitor.objects.filter(user=self.request.user)


class CompetitorLatestCaptureView(APIView):
    """Full plain-text snapshot body for one competitor (for side panel / drill-down)."""

    permission_classes = (IsAuthenticated,)

    def get(self, request, pk: int):
        competitor = get_object_or_404(Competitor.objects.filter(user=request.user), pk=pk)
        snap = Snapshot.objects.filter(competitor=competitor).order_by("-created_at").first()
        if not snap:
            return Response(
                {
                    "has_snapshot": False,
                    "snapshot_id": None,
                    "captured_at": None,
                    "content": "",
                    "char_count": 0,
                    "website_url": competitor.website_url,
                }
            )
        return Response(
            {
                "has_snapshot": True,
                "snapshot_id": snap.id,
                "captured_at": snap.created_at,
                "content": snap.content or "",
                "char_count": len(snap.content or ""),
                "website_url": competitor.website_url,
            }
        )


class CompetitorSnapshotListView(generics.ListAPIView):
    serializer_class = SnapshotSerializer

    def get_queryset(self):
        cid = self.kwargs["competitor_pk"]
        return Snapshot.objects.filter(competitor_id=cid, competitor__user=self.request.user)


class CompetitorRefreshView(APIView):
    def post(self, request, competitor_pk):
        competitor = get_object_or_404(Competitor.objects.filter(user=request.user), pk=competitor_pk)
        # Empty payload: Serializer must receive data= for is_valid() to run.
        ser = SnapshotRefreshSerializer(data={}, context={"competitor": competitor})
        ser.is_valid(raise_exception=True)
        try:
            snap = ser.save()
        except Exception as exc:
            logger.warning(
                "Homepage refresh failed competitor id=%s url=%s: %s",
                competitor.pk,
                competitor.website_url,
                exc,
            )
            return Response(
                {
                    "detail": "Could not fetch or parse the homepage. Check the URL and try again."
                },
                status=status.HTTP_502_BAD_GATEWAY,
            )
        return Response(SnapshotSerializer(snap).data, status=status.HTTP_201_CREATED)


class SnapshotCompareView(APIView):
    """
    GET .../competitors/:id/snapshots/compare/?baseline_id=&current_id=
    Messaging diff, pricing keyword hits, and feature heuristics between two captures.
    """

    def get(self, request, competitor_pk: int):
        baseline_id = request.query_params.get("baseline_id")
        current_id = request.query_params.get("current_id")
        if not baseline_id or not current_id:
            return Response(
                {"detail": "Query parameters baseline_id and current_id are required."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            bid = int(baseline_id)
            cid = int(current_id)
        except ValueError:
            return Response(
                {"detail": "baseline_id and current_id must be integers."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        competitor = get_object_or_404(Competitor.objects.filter(user=request.user), pk=competitor_pk)
        base = get_object_or_404(Snapshot.objects.filter(competitor=competitor), pk=bid)
        cur = get_object_or_404(Snapshot.objects.filter(competitor=competitor), pk=cid)

        data = compare_snapshots(base.content or "", cur.content or "")
        data["baseline_snapshot_id"] = base.id
        data["current_snapshot_id"] = cur.id
        data["baseline_created_at"] = base.created_at
        data["current_created_at"] = cur.created_at
        return Response(data)
