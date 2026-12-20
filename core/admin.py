from django.contrib import admin
from .models import WishItem, WishMap

admin.site.register(WishMap)
admin.site.register(WishItem)