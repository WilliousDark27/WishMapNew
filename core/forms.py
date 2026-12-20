from django import forms
from django.contrib.auth import get_user_model
from .models import WishMap, UserProfile

User = get_user_model()


class RegisterForm(forms.Form):
    email = forms.EmailField(label="Email")
    password1 = forms.CharField(
        label="Пароль",
        min_length=8,
        widget=forms.PasswordInput,
        error_messages={"min_length": "Пароль должен быть не короче 8 символов."},
    )
    password2 = forms.CharField(
        label="Повторите пароль",
        widget=forms.PasswordInput,
    )
    gender = forms.ChoiceField(
        label="Пол (для точной генерации ИИ)",
        choices=UserProfile.Gender.choices,
        initial=UserProfile.Gender.NOT_SPECIFIED,
        required=False,
    )
    agree_pd = forms.BooleanField(
        label="Согласен на обработку персональных данных",
        required=True,
        error_messages={"required": "Необходимо согласие на обработку персональных данных."},
    )

    def clean_email(self):
        email = self.cleaned_data["email"].strip().lower()
        if User.objects.filter(username=email).exists():
            raise forms.ValidationError("Аккаунт с таким email уже зарегистрирован.")
        return email

    def clean(self):
        cleaned_data = super().clean()
        p1 = cleaned_data.get("password1")
        p2 = cleaned_data.get("password2")
        if p1 and p2 and p1 != p2:
            self.add_error("password2", "Пароли не совпадают.")
        return cleaned_data


class LoginForm(forms.Form):
    email = forms.EmailField(label="Email")
    password = forms.CharField(label="Пароль", widget=forms.PasswordInput)


class WishMapForm(forms.ModelForm):
    year = forms.IntegerField(label="Год", initial=2027, min_value=2020, max_value=2050)

    class Meta:
        model = WishMap
        fields = ["title", "year", "background_type", "background_value", "background_image"]