import uuid

from django.conf import settings
from django.db import models


class Report(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="reports"
    )
    competitor = models.ForeignKey(
        "competitors.Competitor", on_delete=models.CASCADE, related_name="reports"
    )
    title = models.CharField(max_length=500)
    content = models.JSONField(default=dict)
    public_id = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    source_snapshot = models.ForeignKey(
        "competitors.Snapshot",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reports",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]

    def __str__(self):
        return self.title


class ReportVersion(models.Model):
    report = models.ForeignKey(Report, on_delete=models.CASCADE, related_name="versions")
    content = models.JSONField(default=dict)
    version_number = models.PositiveIntegerField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-version_number"]
        constraints = [
            models.UniqueConstraint(
                fields=["report", "version_number"], name="uniq_report_version_number"
            ),
        ]
