"""Config and options flow: which location, how far around it."""

from __future__ import annotations

from typing import Any

from homeassistant.config_entries import ConfigEntry, ConfigFlow, ConfigFlowResult, OptionsFlow
from homeassistant.core import callback
from homeassistant.helpers import selector
import voluptuous as vol

from .const import CONF_LOCATION, CONF_RADIUS, DEFAULT_LOCATION, DEFAULT_RADIUS, DOMAIN, MAX_RADIUS


def _schema(now: dict[str, Any]) -> vol.Schema:
    return vol.Schema({
        vol.Required(CONF_LOCATION, default=now.get(CONF_LOCATION, DEFAULT_LOCATION)): selector.EntitySelector(
            selector.EntitySelectorConfig(domain=["zone", "person", "device_tracker"])
        ),
        vol.Required(CONF_RADIUS, default=now.get(CONF_RADIUS, DEFAULT_RADIUS)): selector.NumberSelector(
            selector.NumberSelectorConfig(min=2, max=MAX_RADIUS, step=1, unit_of_measurement="km")
        ),
    })


class BiketrailsConfigFlow(ConfigFlow, domain=DOMAIN):
    VERSION = 1

    async def async_step_user(self, user_input=None) -> ConfigFlowResult:
        if user_input is None:
            return self.async_show_form(step_id="user", data_schema=_schema({}))
        state = self.hass.states.get(user_input[CONF_LOCATION])
        place = state.name if state else user_input[CONF_LOCATION]
        return self.async_create_entry(title=f"Bike trails near {place}", data=user_input)

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> OptionsFlow:
        return BiketrailsOptionsFlow()


class BiketrailsOptionsFlow(OptionsFlow):
    async def async_step_init(self, user_input=None) -> ConfigFlowResult:
        if user_input is not None:
            return self.async_create_entry(data=user_input)
        now = {**self.config_entry.data, **self.config_entry.options}
        return self.async_show_form(step_id="init", data_schema=_schema(now))
