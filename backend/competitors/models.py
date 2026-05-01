from django.conf import settings
from django.db import models


class Competitor(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="competitors"
    )
    name = models.CharField(max_length=255)
    website_url = models.URLField(max_length=2048)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]
        constraints = [
            models.UniqueConstraint(fields=["user", "website_url"], name="uniq_user_website"),
        ]

    def __str__(self):
        return self.name


class Snapshot(models.Model):
    competitor = models.ForeignKey(
        Competitor, on_delete=models.CASCADE, related_name="snapshots"
    )
    content = models.TextField(help_text="Sanitized plain text from homepage scrape")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.competitor.name} @ {self.created_at.isoformat()}"
