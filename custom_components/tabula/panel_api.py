"""Commandes WebSocket du panneau, réservées aux administrateurs de HA."""
from __future__ import annotations

from functools import wraps

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant

from .const import DOMAIN, WIDGET_DOMAINS
from .hub import iter_widgets

ICON = vol.Match(r"^[a-z0-9-]{0,60}$")
ID = vol.Match(r"^[A-Za-z0-9_-]{1,40}$")

BASE_WIDGET = {
    vol.Required("id"): ID,
    vol.Required("type"): vol.In(list(WIDGET_DOMAINS)),
    vol.Optional("entity"): str,
    vol.Optional("name"): str,
    vol.Optional("icon"): ICON,
    vol.Optional("span"): vol.In([12, 6, 4]),
    vol.Optional("perm"): vol.In(["read", "cmd", "pin"]),
}
WIDGET = vol.Schema({**BASE_WIDGET, vol.Optional("items"): [vol.Schema(BASE_WIDGET)]})
PAGE = vol.Schema(
    {
        vol.Required("id"): ID,
        vol.Required("name"): str,
        vol.Optional("icon"): ICON,
        vol.Optional("nav"): bool,
        vol.Optional("maxWidth"): vol.All(int, vol.Range(min=0, max=2000)),
        vol.Optional("align"): vol.In(["start", "center", "spread"]),
        vol.Required("cols"): vol.All([[WIDGET]], vol.Length(min=1, max=6)),
    }
)
PROFILE = vol.Schema(
    {
        vol.Required("id"): ID,
        vol.Required("name"): str,
        vol.Optional("style"): {
            vol.Optional("accent"): vol.Match(r"^#[0-9a-fA-F]{6}$"),
            vol.Optional("card"): vol.All(int, vol.Range(min=0, max=100)),
            vol.Optional("radius"): vol.All(int, vol.Range(min=0, max=40)),
        },
        vol.Required("pages"): vol.All([PAGE], vol.Length(min=1)),
    }
)


def _with_hub(func):
    @wraps(func)
    async def wrapper(hass, connection, msg):
        if (hub := hass.data.get(DOMAIN)) is None:
            connection.send_error(msg["id"], "not_loaded", "Tabula n'est pas chargé")
            return
        await func(hass, hub, connection, msg)

    return wrapper


@websocket_api.websocket_command({vol.Required("type"): "tabula/get"})
@websocket_api.require_admin
@websocket_api.async_response
@_with_hub
async def ws_get(hass, hub, connection, msg):
    fingerprint = await hass.async_add_executor_job(hub.certificate_fingerprint)
    connection.send_result(
        msg["id"],
        {
            "devices": [
                {
                    "id": device_id,
                    "name": d["name"],
                    "model": d["model"],
                    "profile": d["profile"],
                    "connected": device_id in hub.sessions,
                    "battery": hub.telemetry.get(device_id, {}).get("battery"),
                    "screen_size": hub.telemetry.get(device_id, {}).get("screen_size"),
                }
                for device_id, d in hub.devices.items()
            ],
            "profiles": list(hub.profiles.values()),
            "pin_set": bool(hub.data.get("pin")),
            "ca": hub.data.get("ca", ""),
            "fingerprint": fingerprint,
        },
    )


@websocket_api.websocket_command({vol.Required("type"): "tabula/pair_start"})
@websocket_api.require_admin
@websocket_api.async_response
@_with_hub
async def ws_pair_start(hass, hub, connection, msg):
    connection.send_result(msg["id"], hub.start_pairing())


@websocket_api.websocket_command(
    {
        vol.Required("type"): "tabula/device_update",
        vol.Required("device_id"): str,
        vol.Optional("name"): vol.All(str, vol.Length(min=1, max=60)),
        vol.Optional("profile"): str,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
@_with_hub
async def ws_device_update(hass, hub, connection, msg):
    if (device := hub.devices.get(msg["device_id"])) is None:
        connection.send_error(msg["id"], "not_found", "Tablette inconnue")
        return
    for key in ("name", "profile"):
        if key in msg:
            device[key] = msg[key]
    await hub.async_save()
    await hub.async_refresh(msg["device_id"])
    hub.set_telemetry(msg["device_id"], {})
    connection.send_result(msg["id"])


@websocket_api.websocket_command({vol.Required("type"): "tabula/device_remove", vol.Required("device_id"): str})
@websocket_api.require_admin
@websocket_api.async_response
@_with_hub
async def ws_device_remove(hass, hub, connection, msg):
    await hub.async_remove_device(msg["device_id"])
    connection.send_result(msg["id"])


@websocket_api.websocket_command({vol.Required("type"): "tabula/profile_save", vol.Required("profile"): PROFILE})
@websocket_api.require_admin
@websocket_api.async_response
@_with_hub
async def ws_profile_save(hass, hub, connection, msg):
    profile = msg["profile"]
    ids = [w["id"] for w in iter_widgets(profile)]
    if len(ids) != len(set(ids)):
        connection.send_error(msg["id"], "invalid", "Deux widgets ont le même identifiant")
        return
    for widget in iter_widgets(profile):
        entity = widget.get("entity")
        if entity and entity.split(".")[0] not in WIDGET_DOMAINS[widget["type"]]:
            connection.send_error(msg["id"], "invalid", f"{entity} ne convient pas au widget {widget['type']}")
            return
    hub.profiles[profile["id"]] = profile
    await hub.async_save()
    await hub.async_refresh()
    connection.send_result(msg["id"])


@websocket_api.websocket_command({vol.Required("type"): "tabula/profile_delete", vol.Required("profile_id"): str})
@websocket_api.require_admin
@websocket_api.async_response
@_with_hub
async def ws_profile_delete(hass, hub, connection, msg):
    if len(hub.profiles) < 2:
        connection.send_error(msg["id"], "invalid", "Il faut garder au moins un profil")
        return
    hub.profiles.pop(msg["profile_id"], None)
    fallback = next(iter(hub.profiles))
    for device in hub.devices.values():
        if device["profile"] == msg["profile_id"]:
            device["profile"] = fallback
    await hub.async_save()
    await hub.async_refresh()
    connection.send_result(msg["id"])


@websocket_api.websocket_command(
    {
        vol.Required("type"): "tabula/settings_save",
        vol.Optional("pin"): vol.Match(r"^(\d{4,8})?$"),
        vol.Optional("ca"): str,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
@_with_hub
async def ws_settings_save(hass, hub, connection, msg):
    if "pin" in msg:
        await hub.async_set_pin(msg["pin"])
    if "ca" in msg:
        ca = msg["ca"].strip()
        if ca and "BEGIN CERTIFICATE" not in ca:
            connection.send_error(msg["id"], "invalid", "Certificat PEM attendu (jamais la clé privée)")
            return
        if "PRIVATE KEY" in ca:
            connection.send_error(msg["id"], "invalid", "Ne colle jamais une clé privée ici")
            return
        hub.data["ca"] = ca
        await hub.async_save()
    connection.send_result(msg["id"])


def async_register(hass: HomeAssistant) -> None:
    for command in (
        ws_get,
        ws_pair_start,
        ws_device_update,
        ws_device_remove,
        ws_profile_save,
        ws_profile_delete,
        ws_settings_save,
    ):
        websocket_api.async_register_command(hass, command)
