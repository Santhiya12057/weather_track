from django.urls import path

from routing import auth_views, views

urlpatterns = [
    path("health/", views.health_check, name="health-check"),
    path("config/", views.public_config, name="public-config"),
    path("auth/login/", auth_views.login_view, name="auth-login"),
    path("auth/register/", auth_views.register_view, name="auth-register"),
    path("auth/logout/", auth_views.logout_view, name="auth-logout"),
    path("auth/me/", auth_views.me_view, name="auth-me"),
    path("geocode/", views.geocode_search, name="geocode-search"),
    path("forecast/", views.forecast_lookup, name="forecast-lookup"),
    path("routes/analyze/", views.analyze_routes, name="analyze-routes"),
    path("routes/forecast-slice/", views.forecast_slice, name="forecast-slice"),
]
