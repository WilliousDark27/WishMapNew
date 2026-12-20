import base64
import os
import re
from io import BytesIO

from gigachat import GigaChat
from gigachat.models import Chat, Messages, MessagesRole
from PIL import Image

BASE_URL = "https://api.giga.chat/v1"
SCOPE = os.environ.get("GIGACHAT_SCOPE", "GIGACHAT_API_PERS")
TEXT_MODEL = os.environ.get("GIGACHAT_MODEL_TEXT", "GigaChat-3-Ultra")
IMAGE_MODEL = os.environ.get("GIGACHAT_MODEL_IMAGE", "GigaChat-2")


def _get_client(model: str) -> GigaChat:
    return GigaChat(
        base_url=BASE_URL,
        credentials=os.environ["GIGACHAT_CREDENTIALS"],
        scope=SCOPE,
        model=model,
        verify_ssl_certs=False,
        timeout=60,
    )


def generate_board_image(prompt_text: str, style_index: int = 0, gender: str = "none") -> str | None:
    styles = [
        (
            "эстетичная вдохновляющая фотография в стиле Pinterest, мягкий естественный свет, "
            "красивая композиция для доски желаний, без текста и надписей"
        ),
        (
            "атмосферный кинематографичный кадр, тёплые оттенки, журнальная эстетика мечты, "
            "без букв и водяных знаков"
        ),
        (
            "стильная минималистичная иллюстрация в светлых тёплых тонах, чистые формы, "
            "без единой буквы и текста"
        ),
        (
            "художественный кадр в стиле плёночной фотографии, мягкое боке, "
            "вдохновляющая атмосфера, без текста"
        ),
    ]
    style = styles[style_index % len(styles)]

    gender_hint = ""
    if gender == "female":
        gender_hint = (
            " Пользователь карты желаний — женщина. Если по смыслу мечты главным героем "
            "является сам пользователь, изображай женщину. Если в запросе речь о партнёре, "
            "любви, семье, друзьях или детях — изображай людей естественно по смыслу запроса."
        )
    elif gender == "male":
        gender_hint = (
            " Пользователь карты желаний — мужчина. Если по смыслу мечты главным героем "
            "является сам пользователь, изображай мужчину. Если в запросе речь о партнёре, "
            "любви, семье, друзьях или детях — изображай людей естественно по смыслу запроса."
        )

    with _get_client(IMAGE_MODEL) as giga:
        payload = Chat(
            messages=[
                Messages(
                    role=MessagesRole.SYSTEM,
                    content="Ты художник-иллюстратор для карты желаний. Всегда создавай изображение без какого-либо текста на нём.",
                ),
                Messages(
                    role=MessagesRole.USER,
                    content=f"Нарисуй визуальный образ для карты желаний: «{prompt_text}». Стиль: {style}.{gender_hint}",
                ),
            ],
            function_call="auto",
        )
        content = giga.chat(payload).choices[0].message.content
        img_match = re.search(r'<img\s+src="([^"]+)"', content)
        if not img_match:
            return None

        file_id = img_match.group(1)
        image_data = giga.get_image(file_id)
        raw_bytes = base64.b64decode(image_data.content)

        img = Image.open(BytesIO(raw_bytes)).convert("RGB")
        img.thumbnail((1024, 1024))
        buf = BytesIO()
        img.save(buf, format="WEBP", quality=85)
        b64_webp = base64.b64encode(buf.getvalue()).decode("ascii")
        return f"data:image/webp;base64,{b64_webp}"


def generate_sector_quote(sector_label: str, hint: str = "", gender: str = "none") -> str:
    topic = f" по теме «{hint}»" if hint else ""
    gender_hint = ""
    if gender == "female":
        gender_hint = " Если пишешь от первого лица, используй женский род."
    elif gender == "male":
        gender_hint = " Если пишешь от первого лица, используй мужской род."
    prompt = (
        f"Придумай одну короткую вдохновляющую цитату или аффирмацию (1–2 предложения, до 140 символов) "
        f"для сектора карты желаний «{sector_label}»{topic}.{gender_hint} "
        "Напиши только сам текст цитаты на русском языке, без кавычек, без автора и без пояснений."
    )
    with _get_client(TEXT_MODEL) as giga:
        text = giga.chat(prompt).choices[0].message.content.strip()
    return text.strip('«»"\'').strip()[:300]


def generate_daily_quote() -> str:
    prompt = (
        "Напиши одну короткую вдохновляющую цитату дня о мечтах, смелости и вере в себя "
        "(1–2 предложения, до 150 символов) на русском языке. Только сам текст, без кавычек и пояснений."
    )
    with _get_client(TEXT_MODEL) as giga:
        text = giga.chat(prompt).choices[0].message.content.strip()
    return text.strip('«»"\'').strip()[:300]