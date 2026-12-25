"""Favourite trails, stored in Home Assistant and shared by all users."""

from __future__ import annotations

from homeassistant.core import HomeAssistant
from homeassistant.helpers.storage import Store

from .const import DOMAIN, MAX_FAVORITES


class Favorites:
    def __init__(self, hass: HomeAssistant) -> None:
        self.items: list[dict] = []
        self._store: Store = Store(hass, 1, f"{DOMAIN}.favorites")

    async def async_load(self) -> None:
        self.items = (await self._store.async_load() or {}).get("items", [])

    async def async_set(self, item: dict, favorite: bool) -> None:
        items = [i for i in self.items if i["id"] != item["id"]]
        if favorite:
            if len(items) >= MAX_FAVORITES:
                raise ValueError(f"At most {MAX_FAVORITES} favourites")
            items.append(item)
        self.items = items
        await self._store.async_save({"items": items})
