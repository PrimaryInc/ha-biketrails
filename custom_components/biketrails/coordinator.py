"""Data update coordinator: the routes around the chosen location."""

from __future__ import annotations

import logging

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator, UpdateFailed

from . import trails
from .api import BiketrailsError, Overpass
from .const import CONF_LOCATION, CONF_RADIUS, DEFAULT_LOCATION, DEFAULT_RADIUS, DOMAIN, SCAN_INTERVAL

_LOGGER = logging.getLogger(__name__)

type BiketrailsConfigEntry = ConfigEntry["BiketrailsCoordinator"]


class BiketrailsCoordinator(DataUpdateCoordinator[dict]):
    config_entry: BiketrailsConfigEntry

    def __init__(self, hass: HomeAssistant, entry: BiketrailsConfigEntry, overpass: Overpass) -> None:
        super().__init__(hass, _LOGGER, config_entry=entry, name=DOMAIN, update_interval=SCAN_INTERVAL)
        conf = {**entry.data, **entry.options}
        self.location_entity: str = conf.get(CONF_LOCATION) or DEFAULT_LOCATION
        self.radius: float = conf.get(CONF_RADIUS, DEFAULT_RADIUS)
        self.overpass = overpass
        self.fetched_center: tuple[float, float] | None = None

    def center(self) -> tuple[float, float]:
        """Position of the followed entity, falling back to the last one and then home."""
        if state := self.hass.states.get(self.location_entity):
            lat, lon = state.attributes.get("latitude"), state.attributes.get("longitude")
            if lat is not None and lon is not None:
                return lat, lon
        return self.fetched_center or (self.hass.config.latitude, self.hass.config.longitude)

    async def _async_update_data(self) -> dict:
        lat, lon = self.center()
        try:
            found = await self.overpass.routes(trails.around_query(lat, lon, self.radius))
        except BiketrailsError as err:
            raise UpdateFailed(str(err)) from err
        routes = await self.hass.async_add_executor_job(trails.present, found, lat, lon, 25)
        self.fetched_center = (lat, lon)
        return {"center": [lat, lon], "routes": routes}
