import math
from datetime import date, datetime, timezone

SYNODIC_MONTH = 29.53058867
REF_NEW_MOON = datetime(2000, 1, 6, 18, 14, tzinfo=timezone.utc)


def _moon_svg_path(phase: float, cx: float = 50.0, cy: float = 50.0, r: float = 42.0) -> str:
    rx = abs(math.cos(phase * 2 * math.pi)) * r
    if phase <= 0.5:
        sweep = 0 if phase < 0.25 else 1
        return f"M {cx},{cy - r} A {r},{r} 0 0,1 {cx},{cy + r} A {rx:.2f},{r} 0 0,{sweep} {cx},{cy - r} Z"
    sweep = 0 if phase < 0.75 else 1
    return f"M {cx},{cy - r} A {r},{r} 0 0,0 {cx},{cy + r} A {rx:.2f},{r} 0 0,{sweep} {cx},{cy - r} Z"


def get_lunar_info(target_date: date) -> dict:
    dt = datetime(target_date.year, target_date.month, target_date.day, 12, 0, tzinfo=timezone.utc)
    days_since = (dt - REF_NEW_MOON).total_seconds() / 86400.0
    age = days_since % SYNODIC_MONTH
    phase = age / SYNODIC_MONTH
    lunar_day = min(30, int(age) + 1)
    illumination = round((1 - math.cos(2 * math.pi * phase)) / 2 * 100)

    if age < 1.5 or age >= 28.0:
        code, name = "new", "Новолуние"
        tip = "Идеальный день, чтобы создать новую карту желаний 3×3 и сформулировать главные мечты."
        special = True
    elif age < 6.5:
        code, name = "waxing_crescent", "Растущая луна"
        tip = "Отличное время наполнять секторы новыми фотографиями и смелыми намерениями."
        special = False
    elif age < 8.5:
        code, name = "first_quarter", "Первая четверть"
        tip = "Период решимости: добавьте вдохновляющую цитату для самых важных секторов."
        special = False
    elif age < 13.8:
        code, name = "waxing_gibbous", "Прибывающая луна"
        tip = "Хороший момент доработать детали карты и пересмотреть визуальные образы."
        special = False
    elif age < 15.8:
        code, name = "full", "Полнолуние"
        tip = "Пик энергии: посмотрите на карту в полном экране и отметьте всё, что уже сбылось."
        special = True
    elif age < 21.0:
        code, name = "waning_gibbous", "Убывающая луна"
        tip = "Время благодарности за достижения и лёгкой уборки лишних картинок с карты."
        special = False
    elif age < 23.0:
        code, name = "last_quarter", "Последняя четверть"
        tip = "Отпустите устаревшие желания, которые больше не откликаются, и освободите место."
        special = False
    else:
        code, name = "waning_crescent", "Старая луна"
        tip = "Спокойный день для отдыха, размышлений и подготовки идей к следующему новолунию."
        special = False

    return {
        "date": target_date,
        "iso": target_date.isoformat(),
        "age": round(age, 1),
        "lunar_day": lunar_day,
        "illumination": illumination,
        "phase_code": code,
        "phase_name": name,
        "tip": tip,
        "is_special": special,
        "svg_path": _moon_svg_path(phase),
    }