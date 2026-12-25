"""Sensors: how many routes are nearby, and which is closest."""

from __future__ import annotations

from homeassistant.components.sensor import SensorEntity
from homeassistant.core import HomeAssistant
from homeassistant.helpers.device_registry import DeviceEntryType, DeviceInfo
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .const import DOMAIN
from .coordinator import BiketrailsConfigEntry, BiketrailsCoordinator


async def async_setup_entry(
    hass: HomeAssistant, entry: BiketrailsConfigEntry, async_add_entities: AddEntitiesCallback
) -> None:
    async_add_entities([NearbySensor(entry.runtime_data), NearestSensor(entry.runtime_data)])


def _short(route: dict) -> dict:
    return {k: route[k] for k in ("name", "kind", "length_km", "distance_km", "difficulty")}


class _Base(CoordinatorEntity[BiketrailsCoordinator], SensorEntity):
    _attr_has_entity_name = True
    _attr_attribution = "Data © OpenStreetMap contributors (ODbL)"
    _attr_icon = "mdi:bike"

    def __init__(self, coordinator: BiketrailsCoordinator, key: str) -> None:
        super().__init__(coordinator)
        entry = coordinator.config_entry
        self._attr_translation_key = key
        self._attr_unique_id = f"{entry.entry_id}_{key}"
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, entry.entry_id)}, name=entry.title, entry_type=DeviceEntryType.SERVICE
        )


class NearbySensor(_Base):
    def __init__(self, coordinator: BiketrailsCoordinator) -> None:
        super().__init__(coordinator, "nearby")

    @property
    def native_value(self) -> int:
        return len(self.coordinator.data["routes"])

    @property
    def extra_state_attributes(self) -> dict:
        return {"routes": [_short(r) for r in self.coordinator.data["routes"][:10]]}


class NearestSensor(_Base):
    def __init__(self, coordinator: BiketrailsCoordinator) -> None:
        super().__init__(coordinator, "nearest")

    @property
    def native_value(self) -> str | None:
        routes = self.coordinator.data["routes"]
        return routes[0]["name"][:255] if routes else None

    @property
    def extra_state_attributes(self) -> dict:
        routes = self.coordinator.data["routes"]
        return _short(routes[0]) if routes else {}
