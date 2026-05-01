import logging

from rest_framework import serializers

from .models import Competitor, Snapshot
from .services import fetch_homepage_plaintext

logger = logging.getLogger(__name__)


class SnapshotSerializer(serializers.ModelSerializer):
    class Meta:
        model = Snapshot
        fields = ("id", "content", "created_at")
        read_only_fields = fields


class SnapshotSummarySerializer(serializers.ModelSerializer):
    """Lightweight snapshot for list/detail — avoids multi-megabyte list payloads."""

    char_count = serializers.SerializerMethodField()
    excerpt = serializers.SerializerMethodField()

    class Meta:
        model = Snapshot
        fields = ("id", "created_at", "char_count", "excerpt")
        read_only_fields = fields

    def get_char_count(self, obj: Snapshot) -> int:
        return len(obj.content or "")

    def get_excerpt(self, obj: Snapshot) -> str:
        text = (obj.content or "").strip()
        if not text:
            return ""
        max_len = 800
        if len(text) <= max_len:
            return text
        return text[:max_len] + "…"


class CompetitorSerializer(serializers.ModelSerializer):
    snapshots = SnapshotSummarySerializer(many=True, read_only=True)

    class Meta:
        model = Competitor
        fields = ("id", "name", "website_url", "created_at", "updated_at", "snapshots")
        read_only_fields = ("created_at", "updated_at", "snapshots")


class CompetitorCreateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Competitor
        fields = ("name", "website_url")

    def create(self, validated_data):
        user = self.context["request"].user
        competitor = Competitor.objects.create(user=user, **validated_data)
        try:
            text = fetch_homepage_plaintext(competitor.website_url)
            Snapshot.objects.create(competitor=competitor, content=text[:500_000])
            logger.info(
                "Initial homepage snapshot created for competitor id=%s url=%s chars=%s",
                competitor.pk,
                competitor.website_url,
                len(text),
            )
        except Exception as exc:
            logger.warning(
                "Initial homepage fetch failed for competitor id=%s url=%s: %s",
                competitor.pk,
                competitor.website_url,
                exc,
            )
        return competitor


class SnapshotRefreshSerializer(serializers.Serializer):
    def save(self, **kwargs):
        competitor: Competitor = self.context["competitor"]
        text = fetch_homepage_plaintext(competitor.website_url)
        return Snapshot.objects.create(competitor=competitor, content=text[:500_000])
