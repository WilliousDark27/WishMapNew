from django.contrib import admin
from .models import WishItem, WishMap, UserProfile, LunarNote

admin.site.register(WishMap)
admin.site.register(WishItem)
admin.site.register(UserProfile)
admin.site.register(LunarNote)