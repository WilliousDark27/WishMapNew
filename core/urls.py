from django.urls import path
from . import views

urlpatterns = [
    path("", views.home_view, name="home"),
    path("dashboard/", views.dashboard_view, name="dashboard"),
    path("register/", views.register_view, name="register"),
    path("login/", views.login_view, name="login"),
    path("logout/", views.logout_view, name="logout"),
    path("profile/", views.profile_view, name="profile"),
    path("profile/gender/", views.update_gender_view, name="update_gender"),
    path("profile/delete/", views.delete_account_view, name="delete_account"),

    path("maps/create/", views.create_map_view, name="create_map"),
    path("maps/<int:map_id>/", views.board_view, name="board"),
    path("maps/<int:map_id>/delete/", views.delete_map_view, name="delete_map"),
    path("maps/<int:map_id>/background/", views.update_map_bg_api, name="update_map_bg_api"),
    path("maps/<int:map_id>/items/create/", views.create_item_api, name="create_item_api"),

    path("items/<int:item_id>/update/", views.update_item_api, name="update_item_api"),
    path("items/<int:item_id>/delete/", views.delete_item_api, name="delete_item_api"),

    path("ai/generate-image/", views.ai_generate_image_api, name="ai_generate_image_api"),
    path("ai/generate-quote/", views.ai_generate_quote_api, name="ai_generate_quote_api"),
    path("ai/daily-quote/", views.ai_daily_quote_api, name="ai_daily_quote_api"),

    path("staff/", views.staff_dashboard_view, name="staff_dashboard"),
    path("staff/users/<int:user_id>/toggle/", views.staff_toggle_user_view, name="staff_toggle_user"),

    path("stats/", views.stats_view, name="stats"),

    path("lunar/", views.lunar_view, name="lunar"),
    path("lunar/note/", views.save_lunar_note_api, name="save_lunar_note_api"),
]