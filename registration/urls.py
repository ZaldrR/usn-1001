from django.urls import path
from django.contrib.auth.views import LoginView, LogoutView

from . import views

urlpatterns = [
    path("organizer/login/", LoginView.as_view(template_name="registration/login.html"), name="login"),
    path("organizer/logout/", LogoutView.as_view(), name="logout"),
    path("", views.competition_list, name="competition_list"),
    path("competition/<str:competition_id>/register/", views.register, name="register"),
    path("organizer/", views.organizer, name="organizer"),
]
