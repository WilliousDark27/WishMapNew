import base64
import json
import uuid
import calendar
from datetime import date

from django.contrib import messages
from django.contrib.auth import authenticate, get_user_model, login, logout, update_session_auth_hash
from django.contrib.auth.decorators import login_required
from django.contrib.auth.forms import PasswordChangeForm
from django.core.files.base import ContentFile
from django.db.models import Count
from django.http import JsonResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.views.decorators.http import require_POST
from django.utils import timezone
from django.utils.dateparse import parse_date

from .forms import LoginForm, RegisterForm, WishMapForm
from .models import WishItem, WishMap, UserProfile, LunarNote
from .services.ai import generate_board_image, generate_daily_quote, generate_sector_quote
from .services.lunar import get_lunar_info

User = get_user_model()

SECTOR_ICONS = {
    "wealth": "wallet",
    "fame": "trophy",
    "love": "heart",
    "family": "home",
    "me": "sparkles",
    "creativity": "palette",
    "knowledge": "book-open",
    "career": "briefcase",
    "travel": "plane",
}

SECTOR_META = [
    {"code": code, "label": label, "pos": idx, "icon": SECTOR_ICONS.get(code, "star")}
    for idx, (code, label) in enumerate(WishItem.Sector.choices, start=1)
]


def home_view(request):
    if request.user.is_authenticated:
        return redirect("dashboard")
    return render(request, "core/landing.html", {"sectors": SECTOR_META})


def register_view(request):
    if request.user.is_authenticated:
        return redirect("dashboard")

    form = RegisterForm(request.POST or None)
    if request.method == "POST" and form.is_valid():
        email = form.cleaned_data["email"]
        user = User.objects.create_user(
            username=email,
            email=email,
            password=form.cleaned_data["password1"],
        )
        UserProfile.objects.create(
            user=user,
            gender=form.cleaned_data.get("gender") or UserProfile.Gender.NOT_SPECIFIED,
        )
        login(request, user)
        return redirect("dashboard")

    return render(request, "core/register.html", {"form": form})


def login_view(request):
    if request.user.is_authenticated:
        return redirect("dashboard")

    form = LoginForm(request.POST or None)
    if request.method == "POST" and form.is_valid():
        email = form.cleaned_data["email"].strip().lower()
        password = form.cleaned_data["password"]
        user = authenticate(request, username=email, password=password)
        if user is not None:
            login(request, user)
            return redirect("dashboard")
        messages.error(request, "Неверный email или пароль.")

    return render(request, "core/login.html", {"form": form})


@require_POST
def logout_view(request):
    logout(request)
    return redirect("home")


@login_required
def dashboard_view(request):
    all_maps = list(
        WishMap.objects.filter(user=request.user).prefetch_related("items").order_by("-year", "-updated_at")
    )

    year_stats = {}
    for m in all_maps:
        st = year_stats.setdefault(m.year, {"year": m.year, "maps": 0, "total": 0, "fulfilled": 0})
        st["maps"] += 1
        img_items = [item for item in m.items.all() if item.item_type == WishItem.ItemType.IMAGE]
        st["total"] += len(img_items)
        st["fulfilled"] += sum(1 for item in img_items if item.is_fulfilled)

    years_summary = sorted(year_stats.values(), key=lambda x: x["year"], reverse=True)
    for y in years_summary:
        y["percent"] = round((y["fulfilled"] / y["total"]) * 100) if y["total"] else 0

    selected_year = request.GET.get("year", "")
    if selected_year.isdigit():
        maps = [m for m in all_maps if m.year == int(selected_year)]
    else:
        maps = all_maps

    return render(
        request,
        "core/dashboard.html",
        {
            "maps": maps,
            "years_summary": years_summary,
            "selected_year": selected_year,
            "form": WishMapForm(),
        },
    )


@login_required
@require_POST
def create_map_view(request):
    form = WishMapForm(request.POST, request.FILES)
    if form.is_valid():
        wish_map = form.save(commit=False)
        wish_map.user = request.user
        wish_map.save()
        return redirect("board", map_id=wish_map.id)

    messages.error(request, "Проверьте поля формы карты.")
    return redirect("dashboard")


@login_required
@require_POST
def delete_map_view(request, map_id):
    wish_map = get_object_or_404(WishMap, id=map_id, user=request.user)
    wish_map.delete()
    return redirect("dashboard")


@login_required
def board_view(request, map_id):
    wish_map = get_object_or_404(WishMap, id=map_id, user=request.user)
    items = wish_map.items.order_by("z_index", "created_at")
    return render(
        request,
        "core/board.html",
        {
            "wish_map": wish_map,
            "items": items,
            "sectors": SECTOR_META,
        },
    )


@login_required
@require_POST
def update_map_bg_api(request, map_id):
    wish_map = get_object_or_404(WishMap, id=map_id, user=request.user)
    bg_type = request.POST.get("background_type", wish_map.background_type)
    bg_value = request.POST.get("background_value", wish_map.background_value)
    bg_image = request.FILES.get("background_image")

    if bg_image and bg_type == WishMap.BackgroundType.IMAGE:
        if bg_image.size > 10 * 1024 * 1024 or bg_image.content_type not in ("image/jpeg", "image/png", "image/webp"):
            return JsonResponse({"error": "Разрешены JPG/PNG/WebP до 10 МБ."}, status=400)
        wish_map.background_image = bg_image
        bg_type = WishMap.BackgroundType.IMAGE

    if bg_type in WishMap.BackgroundType.values:
        wish_map.background_type = bg_type
    wish_map.background_value = bg_value
    wish_map.save()

    return JsonResponse({
        "background_type": wish_map.background_type,
        "background_value": wish_map.background_value,
        "background_image_url": wish_map.background_image.url if wish_map.background_image else "",
    })


def _serialize_item(item: WishItem) -> dict:
    return {
        "id": item.id,
        "item_type": item.item_type,
        "sector": item.sector,
        "style_variant": item.style_variant,
        "caption": item.caption,
        "quote_text": item.quote_text,
        "image_url": item.image.url if item.image else "",
        "is_fulfilled": item.is_fulfilled,
        "offset_x": item.offset_x,
        "offset_y": item.offset_y,
        "width": item.width,
        "height": item.height,
        "rotation": item.rotation,
        "z_index": item.z_index,
    }


def _apply_image_to_item(item: WishItem, uploaded_file, ai_image_data: str) -> str | None:
    if uploaded_file:
        if uploaded_file.size > 10 * 1024 * 1024 or uploaded_file.content_type not in ("image/jpeg", "image/png", "image/webp"):
            return "Разрешены файлы JPG, PNG и WebP до 10 МБ."
        item.image = uploaded_file
        return None

    if ai_image_data and ai_image_data.startswith("data:image/webp;base64,"):
        b64_str = ai_image_data.split(",", 1)[1]
        img_bytes = base64.b64decode(b64_str)
        filename = f"ai_{uuid.uuid4().hex[:10]}.webp"
        item.image.save(filename, ContentFile(img_bytes), save=False)
        return None

    return None


@login_required
@require_POST
def create_item_api(request, map_id):
    wish_map = get_object_or_404(WishMap, id=map_id, user=request.user)

    item_type = request.POST.get("item_type", WishItem.ItemType.IMAGE)
    if item_type not in WishItem.ItemType.values:
        item_type = WishItem.ItemType.IMAGE

    sector = request.POST.get("sector", WishItem.Sector.ME)
    if sector not in WishItem.Sector.values:
        sector = WishItem.Sector.ME

    style_variant = request.POST.get("style_variant")
    if style_variant not in WishItem.StyleVariant.values:
        style_variant = (
            WishItem.StyleVariant.POLAROID
            if item_type == WishItem.ItemType.IMAGE
            else WishItem.StyleVariant.GLASS
        )

    default_w = 210 if item_type == WishItem.ItemType.IMAGE else 230
    default_h = 220 if item_type == WishItem.ItemType.IMAGE else 120

    item = WishItem(
        wish_map=wish_map,
        item_type=item_type,
        sector=sector,
        style_variant=style_variant,
        caption=(request.POST.get("caption") or "").strip()[:160],
        quote_text=(request.POST.get("quote_text") or "").strip(),
        offset_x=float(request.POST.get("offset_x") or 370),
        offset_y=float(request.POST.get("offset_y") or 370),
        width=float(request.POST.get("width") or default_w),
        height=float(request.POST.get("height") or default_h),
        rotation=float(request.POST.get("rotation") or 0),
        z_index=wish_map.items.count() + 1,
    )

    uploaded_file = request.FILES.get("image")
    ai_image_data = request.POST.get("ai_image_data", "")

    if item_type == WishItem.ItemType.IMAGE:
        if not uploaded_file and not ai_image_data:
            return JsonResponse({"error": "Выберите файл или сгенерируйте картинку через ИИ."}, status=400)
        err = _apply_image_to_item(item, uploaded_file, ai_image_data)
        if err:
            return JsonResponse({"error": err}, status=400)
    elif not item.quote_text:
        return JsonResponse({"error": "Введите текст цитаты."}, status=400)

    item.save()
    return JsonResponse({"item": _serialize_item(item)})


@login_required
@require_POST
def update_item_api(request, item_id):
    item = get_object_or_404(WishItem, id=item_id, wish_map__user=request.user)

    if request.content_type and "application/json" in request.content_type:
        data = json.loads(request.body)
        for field in ("offset_x", "offset_y", "width", "height", "rotation", "z_index"):
            if field in data:
                setattr(item, field, data[field])
        if "sector" in data and data["sector"] in WishItem.Sector.values:
            item.sector = data["sector"]
        if "style_variant" in data and data["style_variant"] in WishItem.StyleVariant.values:
            item.style_variant = data["style_variant"]
        if "caption" in data:
            item.caption = (data["caption"] or "").strip()[:160]
        if "quote_text" in data:
            item.quote_text = (data["quote_text"] or "").strip()
        if "is_fulfilled" in data:
            item.is_fulfilled = bool(data["is_fulfilled"]) if item.item_type == WishItem.ItemType.IMAGE else False
        item.save()
        return JsonResponse({"item": _serialize_item(item)})

    if "sector" in request.POST and request.POST["sector"] in WishItem.Sector.values:
        item.sector = request.POST["sector"]
    if "style_variant" in request.POST and request.POST["style_variant"] in WishItem.StyleVariant.values:
        item.style_variant = request.POST["style_variant"]
    if "caption" in request.POST:
        item.caption = (request.POST.get("caption") or "").strip()[:160]
    if "quote_text" in request.POST:
        item.quote_text = (request.POST.get("quote_text") or "").strip()
    if "is_fulfilled" in request.POST:
        item.is_fulfilled = (
            request.POST.get("is_fulfilled") == "true"
            if item.item_type == WishItem.ItemType.IMAGE
            else False
        )

    err = _apply_image_to_item(item, request.FILES.get("image"), request.POST.get("ai_image_data", ""))
    if err:
        return JsonResponse({"error": err}, status=400)

    item.save()
    return JsonResponse({"item": _serialize_item(item)})


@login_required
@require_POST
def delete_item_api(request, item_id):
    item = get_object_or_404(WishItem, id=item_id, wish_map__user=request.user)
    item.delete()
    return JsonResponse({"ok": True})


@login_required
@require_POST
def ai_generate_image_api(request):
    data = json.loads(request.body)
    prompt = (data.get("prompt") or "").strip()
    style_index = int(data.get("style_index", 0))
    if not prompt:
        return JsonResponse({"error": "Опишите, что нарисовать."}, status=400)

    profile, _ = UserProfile.objects.get_or_create(user=request.user)
    try:
        image = generate_board_image(prompt, style_index=style_index, gender=profile.gender)
    except Exception:
        return JsonResponse({"error": "ИИ временно недоступен. Загрузите свой файл."}, status=503)

    if not image:
        return JsonResponse({"error": "Не удалось нарисовать картинку. Попробуйте перефразировать."}, status=422)

    return JsonResponse({"image": image})


@login_required
@require_POST
def ai_generate_quote_api(request):
    data = json.loads(request.body)
    sector_code = data.get("sector", WishItem.Sector.ME)
    hint = (data.get("hint") or "").strip()
    sector_label = dict(WishItem.Sector.choices).get(sector_code, "Мечты")

    profile, _ = UserProfile.objects.get_or_create(user=request.user)
    try:
        quote = generate_sector_quote(sector_label, hint=hint, gender=profile.gender)
    except Exception:
        return JsonResponse({"error": "ИИ-сервис временно недоступен."}, status=503)

    return JsonResponse({"quote": quote})


@login_required
@require_POST
def ai_daily_quote_api(request):
    try:
        quote = generate_daily_quote()
    except Exception:
        return JsonResponse({"error": "Не удалось получить цитату от ИИ."}, status=503)
    return JsonResponse({"quote": quote})


@login_required
def profile_view(request):
    profile, _ = UserProfile.objects.get_or_create(user=request.user)
    password_form = PasswordChangeForm(request.user, request.POST or None)
    if request.method == "POST" and password_form.is_valid():
        user = password_form.save()
        update_session_auth_hash(request, user)
        messages.success(request, "Пароль успешно изменён.")
        return redirect("profile")
    return render(
        request,
        "core/profile.html",
        {
            "password_form": password_form,
            "profile": profile,
            "gender_choices": UserProfile.Gender.choices,
        },
    )


@login_required
@require_POST
def update_gender_view(request):
    profile, _ = UserProfile.objects.get_or_create(user=request.user)
    gender = request.POST.get("gender")
    if gender in UserProfile.Gender.values:
        profile.gender = gender
        profile.save(update_fields=["gender"])
        messages.success(request, "Параметры профиля обновлены.")
    return redirect("profile")


@login_required
@require_POST
def delete_account_view(request):
    user = request.user
    logout(request)
    user.delete()
    return redirect("home")


@login_required
def staff_dashboard_view(request):
    if not request.user.is_staff:
        messages.error(request, "Доступ только для администратора.")
        return redirect("dashboard")

    users = User.objects.annotate(maps_count=Count("maps")).order_by("-date_joined")
    summary = {
        "users_count": users.count(),
        "maps_count": WishMap.objects.count(),
        "items_count": WishItem.objects.filter(item_type=WishItem.ItemType.IMAGE).count(),
        "fulfilled_count": WishItem.objects.filter(item_type=WishItem.ItemType.IMAGE, is_fulfilled=True).count(),
    }
    return render(request, "core/staff.html", {"users": users, "summary": summary})


@login_required
@require_POST
def staff_toggle_user_view(request, user_id):
    if not request.user.is_staff:
        return redirect("dashboard")

    target_user = get_object_or_404(User, id=user_id)
    if target_user == request.user:
        messages.error(request, "Нельзя изменить свои права.")
        return redirect("staff_dashboard")

    action = request.POST.get("action")
    if action == "toggle_active":
        target_user.is_active = not target_user.is_active
        target_user.save(update_fields=["is_active"])
    elif action == "toggle_staff":
        target_user.is_staff = not target_user.is_staff
        target_user.save(update_fields=["is_staff"])

    return redirect("staff_dashboard")


@login_required
def stats_view(request):
    selected_year_raw = request.GET.get("year", "")
    selected_year = int(selected_year_raw) if selected_year_raw.isdigit() else None

    all_maps = list(
        WishMap.objects.filter(user=request.user).prefetch_related("items").order_by("year")
    )

    years_bucket = {}
    for m in all_maps:
        entry = years_bucket.setdefault(m.year, {"year": m.year, "maps": 0, "total": 0, "fulfilled": 0})
        entry["maps"] += 1
        img_items = [item for item in m.items.all() if item.item_type == WishItem.ItemType.IMAGE]
        entry["total"] += len(img_items)
        entry["fulfilled"] += sum(1 for item in img_items if item.is_fulfilled)

    years_sorted = sorted(years_bucket.values(), key=lambda x: x["year"])
    years_tabs = list(reversed(years_sorted))

    filtered_maps = (
        [m for m in all_maps if m.year == selected_year]
        if selected_year is not None
        else all_maps
    )
    wishes = [
        item
        for m in filtered_maps
        for item in m.items.all()
        if item.item_type == WishItem.ItemType.IMAGE
    ]

    total_wishes = len(wishes)
    fulfilled_wishes = sum(1 for w in wishes if w.is_fulfilled)
    overall_percent = round((fulfilled_wishes / total_wishes) * 100) if total_wishes else 0

    sector_stats = []
    for code, label in WishItem.Sector.choices:
        s_wishes = [w for w in wishes if w.sector == code]
        s_total = len(s_wishes)
        s_fulfilled = sum(1 for w in s_wishes if w.is_fulfilled)
        s_percent = round((s_fulfilled / s_total) * 100) if s_total else 0
        sector_stats.append({
            "code": code,
            "label": label,
            "total": s_total,
            "fulfilled": s_fulfilled,
            "percent": s_percent,
            "icon": SECTOR_ICONS.get(code, "star"),
        })

    chart_data = {
        "year_labels": [str(y["year"]) for y in years_sorted],
        "year_total": [y["total"] for y in years_sorted],
        "year_fulfilled": [y["fulfilled"] for y in years_sorted],
        "sector_labels": [s["label"] for s in sector_stats],
        "sector_total": [s["total"] for s in sector_stats],
        "sector_fulfilled": [s["fulfilled"] for s in sector_stats],
    }

    return render(
        request,
        "core/stats.html",
        {
            "maps_count": len(filtered_maps),
            "total_wishes": total_wishes,
            "fulfilled_wishes": fulfilled_wishes,
            "overall_percent": overall_percent,
            "years_tabs": years_tabs,
            "selected_year": str(selected_year) if selected_year is not None else "",
            "sector_stats": sector_stats,
            "chart_data": chart_data,
        },
    )


MONTH_NAMES_RU = [
    "", "Январь", "Февраль", "Март", "Апрель", "Май", "Июнь",
    "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь",
]


@login_required
def lunar_view(request):
    today = timezone.localdate()
    try:
        year = int(request.GET.get("year", today.year))
        month = int(request.GET.get("month", today.month))
        if not (1 <= month <= 12 and 2000 <= year <= 2100):
            raise ValueError
    except ValueError:
        year, month = today.year, today.month

    prev_year, prev_month = (year - 1, 12) if month == 1 else (year, month - 1)
    next_year, next_month = (year + 1, 1) if month == 12 else (year, month + 1)

    cal = calendar.Calendar(firstweekday=0)
    raw_weeks = cal.monthdatescalendar(year, month)

    start_date = raw_weeks[0][0]
    end_date = raw_weeks[-1][-1]
    notes_qs = LunarNote.objects.filter(
        user=request.user,
        date__range=(start_date, end_date),
    )
    notes_map = {n.date: n.text for n in notes_qs}

    weeks = []
    for raw_week in raw_weeks:
        week_cells = []
        for d in raw_week:
            info = get_lunar_info(d)
            note_text = notes_map.get(d, "")
            info.update({
                "in_month": d.month == month,
                "is_today": d == today,
                "note_text": note_text,
                "has_note": bool(note_text),
            })
            week_cells.append(info)
        weeks.append(week_cells)

    today_info = get_lunar_info(today)
    today_note = LunarNote.objects.filter(user=request.user, date=today).first()
    today_info["note_text"] = today_note.text if today_note else ""

    return render(
        request,
        "core/lunar.html",
        {
            "today_info": today_info,
            "weeks": weeks,
            "year": year,
            "month": month,
            "month_name": MONTH_NAMES_RU[month],
            "prev_year": prev_year,
            "prev_month": prev_month,
            "next_year": next_year,
            "next_month": next_month,
            "weekdays": ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"],
        },
    )


@login_required
@require_POST
def save_lunar_note_api(request):
    data = json.loads(request.body)
    target_date = parse_date(data.get("date") or "")
    if not target_date:
        return JsonResponse({"error": "Некорректная дата."}, status=400)

    text = (data.get("text") or "").strip()
    if text:
        LunarNote.objects.update_or_create(
            user=request.user,
            date=target_date,
            defaults={"text": text},
        )
    else:
        LunarNote.objects.filter(user=request.user, date=target_date).delete()

    return JsonResponse({"ok": True, "has_note": bool(text), "text": text})