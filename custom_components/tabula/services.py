"""Action tabula.notification : une carte en haut de l'écran des tablettes choisies."""
from __future__ import annotations

import voluptuous as vol

from homeassistant.core import HomeAssistant, ServiceCall
from homeassistant.exceptions import ServiceValidationError
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers import device_registry as dr

from .const import DOMAIN

SERVICE = "notification"

SCHEMA = vol.Schema(
    {
        vol.Optional("device_id"): vol.All(cv.ensure_list, [str]),
        vol.Required("primary"): vol.All(cv.string, vol.Length(max=200)),
        vol.Optional("secondary", default=""): vol.All(cv.string, vol.Length(max=500)),
        vol.Optional("icon", default="bell"): cv.string,
        # "#rrggbb" ou [r, g, b] (sélecteur de couleur de Home Assistant)
        vol.Optional("color", default="#29b6f6"): vol.Any(
            vol.Match(r"^#[0-9a-fA-F]{6}$"),
            vol.All([vol.All(vol.Coerce(int), vol.Range(min=0, max=255))], vol.Length(min=3, max=3)),
        ),
        vol.Optional("duration", default=10): vol.All(vol.Coerce(int), vol.Range(min=0, max=3600)),
        vol.Optional("wake", default=True): cv.boolean,
    }
)


def async_register(hass: HomeAssistant) -> None:
    async def handle(call: ServiceCall) -> None:
        hub = hass.data[DOMAIN]
        data = dict(call.data)
        wanted = data.pop("device_id", None)
        if wanted is None:
            targets = list(hub.devices)
        else:
            registry = dr.async_get(hass)
            targets = []
            for ident in wanted:
                entry = registry.async_get(ident)
                found = [i for domain, i in entry.identifiers if domain == DOMAIN] if entry else []
                if not found:
                    raise ServiceValidationError(f"Ce n'est pas une tablette Tabula : {ident}")
                targets += found
        if isinstance(data["color"], list):
            data["color"] = "#%02x%02x%02x" % tuple(data["color"])
        data["icon"] = data["icon"].removeprefix("mdi:")
        if shape := hub.icon_shape(data["icon"]):
            data["shape"] = shape
        for device_id in targets:
            await hub.async_command(device_id, SERVICE, data)

    hass.services.async_register(DOMAIN, SERVICE, handle, schema=SCHEMA)
