from django.urls import path

from .views import (
    CompetitorDetailView,
    CompetitorLatestCaptureView,
    CompetitorListCreateView,
    CompetitorRefreshView,
    CompetitorSnapshotListView,
    SnapshotCompareView,
)

urlpatterns = [
    path("", CompetitorListCreateView.as_view()),
    path("<int:pk>/latest-capture/", CompetitorLatestCaptureView.as_view()),
    path("<int:pk>/", CompetitorDetailView.as_view()),
    path("<int:competitor_pk>/snapshots/compare/", SnapshotCompareView.as_view()),
    path("<int:competitor_pk>/refresh/", CompetitorRefreshView.as_view()),
]
