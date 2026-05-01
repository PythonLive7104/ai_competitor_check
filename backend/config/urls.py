from django.contrib import admin
from django.urls import include, path

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/", include("core.urls")),
    path("api/auth/", include("accounts.urls")),
    path("api/competitors/", include("competitors.urls")),
    path("api/reports/", include("reports.urls")),
    path("api/ai/", include("ai.urls")),
]
