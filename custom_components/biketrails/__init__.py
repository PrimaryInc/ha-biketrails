"""Biketrails: find bike routes and follow them on a map."""

from __future__ import annotations

from pathlib import Path

from homeassistant.components import websocket_api
from homeassistant.components.frontend import add_extra_js_url
from homeassistant.components.http import StaticPathConfig
from homeassistant.const import Platform
from homeassistant.core import Event, HomeAssistant, callback
from homeassistant.helpers.event import async_track_state_change_event
from homeassistant.helpers.typing import ConfigType
import homeassistant.helpers.config_validation as cv
import voluptuous as vol

from . import api, trails
from .const import DOMAIN, MOVE_THRESHOLD_KM
from .coordinator import BiketrailsConfigEntry, BiketrailsCoordinator
from .favorites import Favorites

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)
PLATFORMS = [Platform.SENSOR]
CARD_URL = f"/{DOMAIN}_static/biketrails-card.js"
CARD_VERSION = "0.1.1"

LAT = vol.All(vol.Coerce(float), vol.Range(-90, 90))
LON = vol.All(vol.Coerce(float), vol.Range(-180, 180))
ROUTE_ID = vol.All(str, vol.Match(r"^[rw]\d{1,15}$"))
NAME = vol.All(str, vol.Length(max=200))


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Serve the dashboard card and register its data commands."""
    favorites = Favorites(hass)
    await favorites.async_load()
    hass.data[DOMAIN] = {"favorites": favorites, "overpass": api.Overpass(hass)}
    card = Path(__file__).parent / "frontend" / "biketrails-card.js"
    await hass.http.async_register_static_paths([StaticPathConfig(CARD_URL, str(card), False)])
    add_extra_js_url(hass, f"{CARD_URL}?v={CARD_VERSION}")
    for command in (ws_entries, ws_data, ws_area, ws_route, ws_places, ws_favorites, ws_set_favorite):
        websocket_api.async_register_command(hass, command)
    return True


def _entry(hass: HomeAssistant, entry_id: str | None) -> BiketrailsConfigEntry | None:
    for entry in hass.config_entries.async_loaded_entries(DOMAIN):
        if entry_id in (None, entry.entry_id):
            return entry
    return None


def _center(hass: HomeAssistant, entry_id: str | None) -> tuple[float, float]:
    """Where distances are measured from: the entry's location, else home."""
    if entry := _entry(hass, entry_id):
        return entry.runtime_data.center()
    return hass.config.latitude, hass.config.longitude


@websocket_api.websocket_command({vol.Required("type"): "biketrails/entries"})
@callback
def ws_entries(hass: HomeAssistant, connection, msg: dict) -> None:
    connection.send_result(msg["id"], [
        {"entry_id": e.entry_id, "title": e.title}
        for e in hass.config_entries.async_loaded_entries(DOMAIN)
    ])


@websocket_api.websocket_command({vol.Required("type"): "biketrails/data", vol.Optional("entry_id"): str})
@callback
def ws_data(hass: HomeAssistant, connection, msg: dict) -> None:
    entry = _entry(hass, msg.get("entry_id"))
    if not entry or not entry.runtime_data.data:
        connection.send_error(msg["id"], "not_found", "No Biketrails entry loaded")
        return
    connection.send_result(msg["id"], {
        **entry.runtime_data.data, "title": entry.title, "location_entity": entry.runtime_data.location_entity,
    })


@websocket_api.websocket_command({
    vol.Required("type"): "biketrails/area",
    vol.Required("min_lat"): LAT, vol.Required("max_lat"): LAT,
    vol.Required("min_lon"): LON, vol.Required("max_lon"): LON,
    vol.Optional("entry_id"): str,
})
@websocket_api.async_response
async def ws_area(hass: HomeAssistant, connection, msg: dict) -> None:
    """Routes in any part of the map, fetched on demand."""
    try:
        found = await hass.data[DOMAIN]["overpass"].routes(trails.box_query(trails.clamp_box(msg)))
    except api.BiketrailsError as err:
        connection.send_error(msg["id"], "cannot_connect", str(err))
        return
    lat, lon = _center(hass, msg.get("entry_id"))
    routes = await hass.async_add_executor_job(trails.present, found, lat, lon, 25)
    connection.send_result(msg["id"], {"center": [lat, lon], "routes": routes})


@websocket_api.websocket_command({
    vol.Required("type"): "biketrails/route",
    vol.Required("route_id"): ROUTE_ID, vol.Required("name"): NAME,
    vol.Required("lat"): LAT, vol.Required("lon"): LON,
    vol.Optional("entry_id"): str,
})
@websocket_api.async_response
async def ws_route(hass: HomeAssistant, connection, msg: dict) -> None:
    """One route in fine detail, for following it."""
    query = trails.route_query(msg["route_id"], msg["name"], msg["lat"], msg["lon"])
    try:
        found = await hass.data[DOMAIN]["overpass"].routes(query)
    except api.BiketrailsError as err:
        connection.send_error(msg["id"], "cannot_connect", str(err))
        return
    if not found:
        connection.send_error(msg["id"], "not_found", "The route is no longer in OpenStreetMap")
        return
    lat, lon = _center(hass, msg.get("entry_id"))
    routes = await hass.async_add_executor_job(trails.present, found, lat, lon, 3)
    # Two unconnected trails can share a name: take the one closest to the asked point.
    best = min(routes, key=lambda r: trails.distance_km(msg["lat"], msg["lon"], r["lat"], r["lon"]))
    connection.send_result(msg["id"], {**best, "id": msg["route_id"]})


@websocket_api.websocket_command({
    vol.Required("type"): "biketrails/places",
    vol.Required("query"): vol.All(str, vol.Strip, vol.Length(min=2, max=60)),
})
@websocket_api.async_response
async def ws_places(hass: HomeAssistant, connection, msg: dict) -> None:
    try:
        connection.send_result(msg["id"], await api.search_places(hass, msg["query"]))
    except api.BiketrailsError as err:
        connection.send_error(msg["id"], "cannot_connect", str(err))


@websocket_api.websocket_command({vol.Required("type"): "biketrails/favorites"})
@callback
def ws_favorites(hass: HomeAssistant, connection, msg: dict) -> None:
    connection.send_result(msg["id"], hass.data[DOMAIN]["favorites"].items)


@websocket_api.websocket_command({
    vol.Required("type"): "biketrails/favorites/set",
    vol.Required("favorite"): bool,
    vol.Required("route_id"): ROUTE_ID, vol.Required("name"): NAME,
    vol.Required("lat"): LAT, vol.Required("lon"): LON,
})
@websocket_api.async_response
async def ws_set_favorite(hass: HomeAssistant, connection, msg: dict) -> None:
    favorites = hass.data[DOMAIN]["favorites"]
    item = {"id": msg["route_id"], "name": msg["name"], "lat": msg["lat"], "lon": msg["lon"]}
    try:
        await favorites.async_set(item, msg["favorite"])
    except ValueError as err:
        connection.send_error(msg["id"], "too_many", str(err))
        return
    connection.send_result(msg["id"], favorites.items)


async def async_setup_entry(hass: HomeAssistant, entry: BiketrailsConfigEntry) -> bool:
    coordinator = BiketrailsCoordinator(hass, entry, hass.data[DOMAIN]["overpass"])
    await coordinator.async_config_entry_first_refresh()
    entry.runtime_data = coordinator
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    entry.async_on_unload(entry.add_update_listener(_reload))

    @callback
    def _moved(_event: Event) -> None:
        last = coordinator.fetched_center
        if last and trails.distance_km(*last, *coordinator.center()) >= MOVE_THRESHOLD_KM:
            hass.async_create_task(coordinator.async_request_refresh())

    entry.async_on_unload(async_track_state_change_event(hass, [coordinator.location_entity], _moved))
    return True


async def _reload(hass: HomeAssistant, entry: BiketrailsConfigEntry) -> None:
    await hass.config_entries.async_reload(entry.entry_id)


async def async_unload_entry(hass: HomeAssistant, entry: BiketrailsConfigEntry) -> bool:
    return await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
