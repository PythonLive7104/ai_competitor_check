from django.urls import path

from .views import (
    AiStatusView,
    CompanyCoachView,
    GenerateReportView,
    PositioningComparisonReportView,
)

urlpatterns = [
    path("status/", AiStatusView.as_view(), name="ai-status"),
    path("generate-report/", GenerateReportView.as_view(), name="generate-report"),
    path("company-coach/", CompanyCoachView.as_view(), name="company-coach"),
    path("comparison-report/", PositioningComparisonReportView.as_view(), name="comparison-report"),
]
