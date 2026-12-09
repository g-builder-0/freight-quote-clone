from django.urls import path
from rest_framework.routers import DefaultRouter

from .accounts import LoginView, LogoutView, MeView, RegisterView
from .saved_contacts import SavedContactViewSet
from .views import (
    BookingViewSet,
    CarrierUpdateView,
    ClassPreviewView,
    LimitsView,
    PickupDatesView,
    PricePreviewView,
    QuoteRequestViewSet,
    QuoteViewSet,
)

router = DefaultRouter()
router.register("quote-requests", QuoteRequestViewSet, basename="quote-request")
router.register("quotes", QuoteViewSet, basename="quote")
router.register("bookings", BookingViewSet, basename="booking")
router.register("saved-contacts", SavedContactViewSet, basename="saved-contact")

urlpatterns = [
    *router.urls,
    path("auth/register/", RegisterView.as_view(), name="register"),
    path("auth/login/", LoginView.as_view(), name="login"),
    path("auth/logout/", LogoutView.as_view(), name="logout"),
    path("auth/me/", MeView.as_view(), name="me"),
    path("carrier-updates/", CarrierUpdateView.as_view(), name="carrier-updates"),
    path("class-preview/", ClassPreviewView.as_view(), name="class-preview"),
    path("limits/", LimitsView.as_view(), name="limits"),
    path("pickup-dates/", PickupDatesView.as_view(), name="pickup-dates"),
    path("price-preview/", PricePreviewView.as_view(), name="price-preview"),
]
