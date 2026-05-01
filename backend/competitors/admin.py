from django.contrib import admin

from .models import Competitor, Snapshot


class SnapshotInline(admin.TabularInline):
    model = Snapshot
    extra = 0
    readonly_fields = ("created_at",)


@admin.register(Competitor)
class CompetitorAdmin(admin.ModelAdmin):
    list_display = ("name", "website_url", "user")
    list_filter = ("user",)
    inlines = [SnapshotInline]


@admin.register(Snapshot)
class SnapshotAdmin(admin.ModelAdmin):
    list_display = ("competitor", "created_at")
