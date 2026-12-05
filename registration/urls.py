from django.urls import path
from django.contrib.auth.views import LoginView, LogoutView

from . import views, workflow

urlpatterns = [
    path("verify-email/", workflow.verify_email, name="verify_email"),
    path("applications/", workflow.my_applications, name="my_applications"),
    path("applications/<int:pk>/cancel/", workflow.cancel_application, name="cancel_application"),
    path("organizer/applications/<int:pk>/decide/", workflow.decide_application, name="decide_application"),
    path("organizer/login/", LoginView.as_view(template_name="registration/login.html"), name="login"),
    path("organizer/logout/", LogoutView.as_view(), name="logout"),
    path("", views.competition_list, name="competition_list"),
    path("competition/<str:competition_id>/register/", views.register, name="register"),
    path("organizer/", views.organizer, name="organizer"),
]
