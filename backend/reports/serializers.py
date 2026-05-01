from django.db import models
from rest_framework import serializers

from competitors.models import Snapshot
from .models import Report, ReportVersion


class ReportVersionSerializer(serializers.ModelSerializer):
    class Meta:
        model = ReportVersion
        fields = ("id", "content", "version_number", "created_at")
        read_only_fields = fields


class ReportSerializer(serializers.ModelSerializer):
    versions = ReportVersionSerializer(many=True, read_only=True)

    class Meta:
        model = Report
        fields = (
            "id",
            "title",
            "content",
            "public_id",
            "competitor",
            "source_snapshot",
            "created_at",
            "updated_at",
            "versions",
        )
        read_only_fields = ("public_id", "created_at", "updated_at", "versions")


class ReportPublicSerializer(serializers.ModelSerializer):
    class Meta:
        model = Report
        fields = ("title", "content", "updated_at")


class ReportWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = Report
        fields = ("title", "content", "competitor", "source_snapshot")

    def validate_competitor(self, value):
        user = self.context["request"].user
        if not user.competitors.filter(pk=value.pk).exists():
            raise serializers.ValidationError("Invalid competitor.")
        return value

    def validate_source_snapshot(self, value):
        if value is None:
            return value
        user = self.context["request"].user
        if not Snapshot.objects.filter(pk=value.pk, competitor__user=user).exists():
            raise serializers.ValidationError("Invalid snapshot.")
        return value


class ReportVersionCreateSerializer(serializers.ModelSerializer):
    class Meta:
        model = ReportVersion
        fields = ("content",)

    def create(self, validated_data):
        report: Report = self.context["report"]
        max_v = report.versions.aggregate(max_v=models.Max("version_number"))["max_v"] or 0
        return ReportVersion.objects.create(
            report=report,
            version_number=max_v + 1,
            content=validated_data["content"],
        )
