from django.conf import settings
from django.db import models


class WishMap(models.Model):
    class BackgroundType(models.TextChoices):
        COLOR = "color", "Цвет"
        GRADIENT = "gradient", "Градиент"
        IMAGE = "image", "Изображение"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="maps",
    )
    title = models.CharField("Название карты", max_length=100)
    year = models.PositiveIntegerField("Год", default=2027)
    background_type = models.CharField(
        "Тип фона",
        max_length=16,
        choices=BackgroundType.choices,
        default=BackgroundType.COLOR,
    )
    background_value = models.CharField(
        "Значение фона",
        max_length=255,
        default="#FAFAFD",
    )
    background_image = models.ImageField(
        "Фоновое изображение",
        upload_to="map_backgrounds/",
        blank=True,
        null=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    @property
    def total_items_count(self):
        return self.items.filter(item_type=WishItem.ItemType.IMAGE).count()

    @property
    def fulfilled_count(self):
        return self.items.filter(item_type=WishItem.ItemType.IMAGE, is_fulfilled=True).count()

    @property
    def preview_image_url(self):
        if self.background_type == self.BackgroundType.IMAGE and self.background_image:
            return self.background_image.url
        img_item = self.items.exclude(image="").exclude(image__isnull=True).first()
        return img_item.image.url if img_item else ""

    def __str__(self):
        return f"{self.title} ({self.year})"


class WishItem(models.Model):
    class Sector(models.TextChoices):
        WEALTH = "wealth", "Богатство"
        FAME = "fame", "Успех и слава"
        LOVE = "love", "Любовь и брак"
        FAMILY = "family", "Семья и дом"
        ME = "me", "Личное я"
        CREATIVITY = "creativity", "Творчество"
        KNOWLEDGE = "knowledge", "Знания и мудрость"
        CAREER = "career", "Карьера и бизнес"
        TRAVEL = "travel", "Путешествия"

    class ItemType(models.TextChoices):
        IMAGE = "image", "Картинка"
        QUOTE = "quote", "Цитата"

    class StyleVariant(models.TextChoices):
        PLAIN = "plain", "Без рамки"
        POLAROID = "polaroid", "Полароид"
        ROUNDED = "rounded", "Скруглённая"
        GLASS = "glass", "Стекло"
        STICKER = "sticker", "Стикер"
        ACCENT = "accent", "Акцент"

    wish_map = models.ForeignKey(
        WishMap,
        on_delete=models.CASCADE,
        related_name="items",
    )
    item_type = models.CharField(
        "Тип элемента",
        max_length=16,
        choices=ItemType.choices,
        default=ItemType.IMAGE,
    )
    sector = models.CharField(
        "Сектор карты",
        max_length=24,
        choices=Sector.choices,
        default=Sector.ME,
    )
    style_variant = models.CharField(
        "Стиль оформления",
        max_length=16,
        choices=StyleVariant.choices,
        default=StyleVariant.POLAROID,
    )
    caption = models.CharField("Подпись", max_length=160, blank=True)
    quote_text = models.TextField("Текст цитаты", blank=True)
    image = models.ImageField(
        "Изображение",
        upload_to="board_items/",
        blank=True,
        null=True,
    )
    is_fulfilled = models.BooleanField("Сбылось", default=False)

    offset_x = models.FloatField("Координата X", default=370)
    offset_y = models.FloatField("Координата Y", default=370)
    width = models.FloatField("Ширина", default=220)
    height = models.FloatField("Высота", default=220)
    rotation = models.FloatField("Поворот", default=0)
    z_index = models.IntegerField("Слой", default=1)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.caption or self.quote_text[:40] or f"Элемент #{self.pk}"



class UserProfile(models.Model):
    class Gender(models.TextChoices):
        NOT_SPECIFIED = "none", "Не указан"
        MALE = "male", "Мужской"
        FEMALE = "female", "Женский"

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="profile",
    )
    gender = models.CharField(
        "Пол",
        max_length=16,
        choices=Gender.choices,
        default=Gender.NOT_SPECIFIED,
    )

    def __str__(self):
        return f"Профиль {self.user}"



class LunarNote(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="lunar_notes",
    )
    date = models.DateField("Дата")
    text = models.TextField("Заметка")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ("user", "date")

    def __str__(self):
        return f"{self.user} — {self.date}"