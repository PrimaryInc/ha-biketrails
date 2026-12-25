"""Calls to OpenStreetMap (Overpass) and Kartverket."""

from __future__ import annotations

import asyncio
import time

import aiohttp
from homeassistant.core import HomeAssistant
from homeassistant.helpers.aiohttp_client import async_get_clientsession

from . import trails
from .const import CACHE_SECONDS, OVERPASS_URL, PLACES_URL, USER_AGENT, WORLD_PLACES_URL


class BiketrailsError(Exception):
    """A server could not be reached or did not answer properly."""


class Overpass:
    """One request at a time, cached, to be kind to the free public server."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self._lock = asyncio.Lock()
        self._cache: dict[str, tuple[float, list[dict]]] = {}

    async def routes(self, query: str) -> list[dict]:
        async with self._lock:
            if (hit := self._cache.get(query)) and time.monotonic() - hit[0] < CACHE_SECONDS:
                return hit[1]
            elements = await self._fetch(query)
            routes = await self.hass.async_add_executor_job(trails.build_routes, elements)
            self._cache[query] = (time.monotonic(), routes)
            while len(self._cache) > 12:
                self._cache.pop(next(iter(self._cache)))
            return routes

    async def _fetch(self, query: str) -> list[dict]:
        session = async_get_clientsession(self.hass)
        for attempt in (1, 2):
            try:
                async with session.post(
                    OVERPASS_URL, data={"data": query}, headers={"User-Agent": USER_AGENT},
                    timeout=aiohttp.ClientTimeout(total=100),
                ) as response:
                    if response.status in (429, 504) and attempt == 1:
                        await asyncio.sleep(10)
                        continue
                    response.raise_for_status()
                    body = await response.json()
            except (aiohttp.ClientError, TimeoutError, ValueError) as err:
                raise BiketrailsError(f"OpenStreetMap did not answer: {err}") from err
            # Overpass reports a timeout or out of memory in a 200 answer.
            if "error" in body.get("remark", ""):
                raise BiketrailsError("OpenStreetMap could not finish the search. Try a smaller area.")
            return body["elements"]
        raise BiketrailsError("OpenStreetMap is busy. Try again shortly.")


async def _get_places(hass: HomeAssistant, url: str, params: dict, parse) -> list[dict]:
    try:
        async with async_get_clientsession(hass).get(
            url, params=params, headers={"User-Agent": USER_AGENT}, timeout=aiohttp.ClientTimeout(total=10),
        ) as response:
            response.raise_for_status()
            return parse(await response.json())
    except (aiohttp.ClientError, TimeoutError, ValueError, KeyError) as err:
        raise BiketrailsError(f"Place search failed: {err}") from err


async def search_places(hass: HomeAssistant, query: str) -> list[dict]:
    """Norwegian and worldwide places; one source failing does not hide the other."""
    found = await asyncio.gather(
        _get_places(hass, PLACES_URL, {"sok": f"{query}*", "fuzzy": "false", "treffPerSide": "10",
                                       "utkoordsys": "4258"}, trails.norwegian_places),
        _get_places(hass, WORLD_PLACES_URL, {"q": query, "limit": "10", "lang": "en"}, trails.world_places),
        return_exceptions=True,
    )
    if all(isinstance(f, BaseException) for f in found):
        raise found[0]
    return trails.merge_places(*([] if isinstance(f, BaseException) else f for f in found), query)
