from django.urls import path

from .views import (
    ReportDetailView,
    ReportExportPdfView,
    ReportListCreateView,
    ReportVersionListCreateView,
)

urlpatterns = [
    path("", ReportListCreateView.as_view()),
    path("<int:pk>/", ReportDetailView.as_view()),
    path("<int:pk>/export/pdf/", ReportExportPdfView.as_view()),
    path("<int:report_pk>/versions/", ReportVersionListCreateView.as_view()),
]
