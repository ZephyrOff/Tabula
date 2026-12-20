"""Tabula : tablettes murales pour Home Assistant."""
from __future__ import annotations

from pathlib import Path

from homeassistant.components import frontend, panel_custom
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import Platform
from homeassistant.core import HomeAssistant
from homeassistant.helpers.device_registry import DeviceEntry

from . import panel_api, services
from .const import DOMAIN, STATIC_URL
from .device_ws import TabulaDeviceView
from .hub import Hub

PLATFORMS = [
    Platform.BINARY_SENSOR,
    Platform.BUTTON,
    Platform.NOTIFY,
    Platform.NUMBER,
    Platform.SELECT,
    Platform.SENSOR,
    Platform.SWITCH,
]


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    hub = Hub(hass)
    await hub.async_load()
    hass.data[DOMAIN] = hub

    # les routes HTTP ne se retirent pas : une seule inscription par démarrage
    if not hass.data.get(f"{DOMAIN}_registered"):
        hass.data[f"{DOMAIN}_registered"] = True
        await hass.http.async_register_static_paths(
            [StaticPathConfig(STATIC_URL, str(Path(__file__).parent / "frontend"), False)]
        )
        hass.http.register_view(TabulaDeviceView())
        panel_api.async_register(hass)

    await panel_custom.async_register_panel(
        hass,
        frontend_url_path=DOMAIN,
        webcomponent_name="tabula-panel",
        module_url=f"{STATIC_URL}/tabula-panel.js?v=0.6.0",
        sidebar_title="Tabula",
        sidebar_icon="mdi:tablet-dashboard",
        require_admin=True,
    )
    services.async_register(hass)
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    if not await hass.config_entries.async_unload_platforms(entry, PLATFORMS):
        return False
    frontend.async_remove_panel(hass, DOMAIN)
    hass.services.async_remove(DOMAIN, services.SERVICE)
    hub: Hub = hass.data.pop(DOMAIN)
    for session in list(hub.sessions.values()):
        await session.async_close()
    return True


async def async_remove_config_entry_device(hass: HomeAssistant, entry: ConfigEntry, device: DeviceEntry) -> bool:
    hub: Hub = hass.data[DOMAIN]
    for domain, device_id in device.identifiers:
        if domain == DOMAIN:
            await hub.async_remove_device(device_id)
    return True
