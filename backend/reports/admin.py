from django.contrib import admin

from .models import Report, ReportVersion


class VersionInline(admin.TabularInline):
    model = ReportVersion
    extra = 0
    readonly_fields = ("created_at", "version_number")


@admin.register(Report)
class ReportAdmin(admin.ModelAdmin):
    list_display = ("title", "user", "competitor", "updated_at")
    list_filter = ("user",)
    inlines = [VersionInline]


@admin.register(ReportVersion)
class ReportVersionAdmin(admin.ModelAdmin):
    list_display = ("report", "version_number", "created_at")
