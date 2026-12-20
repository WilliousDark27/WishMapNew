from django.contrib import admin
from .models import WishItem, WishMap, UserProfile

admin.site.register(WishMap)
admin.site.register(WishItem)
admin.site.register(UserProfile)