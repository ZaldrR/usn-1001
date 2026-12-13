from django.urls import path
from django.contrib.auth.views import LoginView, LogoutView

from . import demo_api, views, workflow

urlpatterns = [
    path("demo/", demo_api.demo, name="demo"),
    path("demo/state/", demo_api.state, name="demo_state"),
    path("demo/enter/", demo_api.enter, name="demo_enter"),
    path("demo/organizer-login/", demo_api.enter_organizer, name="demo_organizer_login"),
    path("demo/logout/", demo_api.leave, name="demo_logout"),
    path("demo/competitions/<str:competition_id>/remind/", demo_api.remind, name="demo_remind"),
    path("verify-email/", workflow.verify_email, name="verify_email"),
    path("applications/", workflow.my_applications, name="my_applications"),
    path("applications/<int:pk>/", workflow.application_detail, name="application_detail"),
    path("applications/<int:pk>/assignment-response/", workflow.respond_to_assignment, name="assignment_response"),
    path("applications/<int:pk>/cancel/", workflow.cancel_application, name="cancel_application"),
    path("organizer/applications/<int:pk>/decide/", workflow.decide_application, name="decide_application"),
    path("organizer/login/", LoginView.as_view(template_name="registration/login.html"), name="login"),
    path("organizer/logout/", LogoutView.as_view(), name="logout"),
    path("", views.competition_list, name="competition_list"),
    path("competition/<str:competition_id>/", views.competition_detail, name="competition_detail"),
    path("competition/<str:competition_id>/register/", views.register, name="register"),
    path("competition/<str:competition_id>/register/<int:application_id>/", views.register, name="edit_registration"),
    path("organizer/competitions/", views.organizer_competitions, name="organizer_competitions"),
    path("organizer/", views.organizer, name="organizer"),
]
