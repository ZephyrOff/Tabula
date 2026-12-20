"""Commandes WebSocket du panneau, réservées aux administrateurs de HA."""
from __future__ import annotations

from functools import wraps

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant

from .assets import async_load_image, async_save_image
from .const import DOMAIN, ELEMENT_COLORS, ENTITY_KEYS, ENTITY_LISTS, GESTURES, WIDGET_DOMAINS
from .hub import iter_widgets

# « nom » (Material Design Icons) ou « pack:nom » (pack d'icônes ajouté à HA)
ICON = vol.Match(r"^([a-z0-9_-]{1,30}:)?[A-Za-z0-9_-]{0,80}$")
# dessin d'une icône de pack, relevé par le panneau : la tablette ne peut pas exécuter le pack
SHAPE = vol.Schema(
    {
        vol.Required("path"): vol.All(str, vol.Length(max=30000)),
        vol.Optional("secondary"): vol.All(str, vol.Length(max=30000)),
        vol.Required("viewBox"): vol.Match(r"^[0-9. -]{3,60}$"),
    }
)
ID = vol.Match(r"^[A-Za-z0-9_-]{1,40}$")

TEXT = vol.All(str, vol.Length(max=255))
TEMPLATE = vol.All(str, vol.Length(max=4000))
COLOR = vol.Match(r"^(#[0-9a-fA-F]{6})?$")
ENTITY = vol.Match(r"^[a-z_]+\.[a-z0-9_]+$")
IMAGE = vol.Match(r"^([0-9a-f]{16})?$")
ACTION = vol.Schema(
    {
        vol.Required("action"): vol.In(["none", "toggle", "more-info", "navigate", "popup", "perform-action"]),
        vol.Optional("page"): ID,
        vol.Optional("popup"): ID,
        vol.Optional("entity"): ENTITY,
        vol.Optional("service"): vol.Match(r"^[a-z0-9_]+\.[a-z0-9_]+$"),
        vol.Optional("target"): vol.Any(ENTITY, [ENTITY]),
        vol.Optional("data"): dict,
    }
)

# apparence appliquée quand une règle d'état est vraie
RULE = vol.Schema(
    {
        vol.Optional("entity"): ENTITY,
        vol.Optional("op"): vol.In(["eq", "ne", "lt", "gt"]),
        vol.Optional("value"): TEXT,
        vol.Optional("icon"): ICON,
        vol.Optional("anim"): vol.In(["none", "pulse", "spin"]),
        vol.Optional("secondary"): TEXT,
        **{vol.Optional(k): bool for k in ("hide_graph", "hide_slider", "hide_buttons")},
        **{vol.Optional(k): COLOR for k in ("card_color", "border_color", "text_color", *ELEMENT_COLORS)},
    }
)

BASE_WIDGET = {
    vol.Required("id"): ID,
    vol.Required("type"): vol.In(list(WIDGET_DOMAINS)),
    vol.Optional("entity"): str,
    vol.Optional("name"): TEMPLATE,
    vol.Optional("secondary"): TEMPLATE,
    vol.Optional("secondary_color"): COLOR,
    vol.Optional("icon"): ICON,
    vol.Optional("color"): COLOR,
    vol.Optional("color2"): COLOR,
    **{vol.Optional(k): COLOR for k in ELEMENT_COLORS},
    vol.Optional("span"): vol.In([12, 9, 8, 6, 4, 3, 0]),
    vol.Optional("perm"): vol.In(["read", "cmd", "pin"]),
    vol.Optional("visible"): {vol.Optional("entity"): ENTITY, vol.Optional("state"): TEXT, vol.Optional("invert"): bool},
    **{vol.Optional(f"{g}_action"): ACTION for g in GESTURES},
    **{vol.Optional(k): ENTITY for k in ENTITY_KEYS},
    **{vol.Optional(k): [ENTITY] for k in ENTITY_LISTS},
    vol.Optional("image"): IMAGE,
    vol.Optional("style"): vol.In(["row", "tile", "band", "card"]),
    vol.Optional("kind"): vol.In(["state", "presence", "power", "open", "battery"]),
    vol.Optional("graph"): bool,
    vol.Optional("graph_color"): COLOR,
    vol.Optional("graph_style"): vol.In(["full", "smooth"]),
    vol.Optional("graph_opacity"): vol.All(int, vol.Range(min=5, max=100)),
    vol.Optional("button_size"): vol.All(int, vol.Range(min=70, max=160)),
    vol.Optional("shade"): vol.All(int, vol.Range(min=0, max=90)),
    vol.Optional("height"): vol.All(int, vol.Range(min=80, max=400)),
    vol.Optional("text_size"): vol.All(int, vol.Range(min=12, max=80)),
    vol.Optional("text_color"): COLOR,
    vol.Optional("text_bg"): COLOR,
    vol.Optional("text_bg_opacity"): vol.All(int, vol.Range(min=0, max=100)),
    vol.Optional("text_align"): vol.In(["left", "center", "right"]),
    vol.Optional("text_valign"): vol.In(["top", "middle", "bottom"]),
    vol.Optional("text_shadow"): bool,
    vol.Optional("members"): vol.All(
        [{vol.Required("entity"): ENTITY, vol.Optional("name"): TEXT, vol.Optional("icon"): ICON, vol.Optional("color"): COLOR}],
        vol.Length(max=30),
    ),
    vol.Optional("members_bg"): COLOR,
    vol.Optional("card_color"): COLOR,
    vol.Optional("card_opacity"): vol.All(int, vol.Range(min=0, max=100)),
    vol.Optional("radius"): vol.All(int, vol.Range(min=0, max=40)),
    vol.Optional("border_color"): COLOR,
    vol.Optional("button_open"): bool,
    vol.Optional("button_stop"): bool,
    vol.Optional("button_close"): bool,
    vol.Optional("hours"): vol.All(int, vol.Range(min=1, max=168)),
    vol.Optional("slider"): bool,
    vol.Optional("expand"): bool,
    vol.Optional("buttons"): bool,
    vol.Optional("projection"): vol.All(int, vol.Range(min=0, max=100)),
    vol.Optional("extra"): bool,
    vol.Optional("art"): bool,
    vol.Optional("background"): bool,
    vol.Optional("rules"): vol.All([RULE], vol.Length(max=20)),
    vol.Optional("gradient"): bool,
    vol.Optional("swap"): bool,
    vol.Optional("margin_top"): vol.All(int, vol.Range(min=0, max=80)),
    vol.Optional("margin_bottom"): vol.All(int, vol.Range(min=0, max=80)),
    vol.Optional("gap"): vol.All(int, vol.Range(min=0, max=30)),
    vol.Optional("points"): vol.All(int, vol.Range(min=2, max=9)),
    vol.Optional("device_type"): vol.In(["hue", "aqara"]),
    vol.Optional("segments"): vol.All(int, vol.Range(min=2, max=50)),
    vol.Optional("topic"): TEXT,
    vol.Optional("text"): TEMPLATE,
    vol.Optional("activity"): TEXT,
    vol.Optional("source"): TEXT,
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
        vol.Optional("widths"): vol.All([vol.All(vol.Coerce(float), vol.Range(min=0.25, max=4))], vol.Length(max=6)),
    }
)
# un popup : une page flottante avec ses propres colonnes
POPUP = vol.Schema(
    {
        vol.Required("id"): ID,
        vol.Required("name"): str,
        vol.Optional("icon"): ICON,
        vol.Required("cols"): vol.All([[WIDGET]], vol.Length(min=1, max=3)),
        vol.Optional("position"): vol.In(["bottom", "center", "right", "full"]),
        vol.Optional("timeout"): vol.All(int, vol.Range(min=0, max=600)),
        vol.Optional("dim"): bool,
        vol.Optional("wake"): bool,
        vol.Optional("dock"): bool,
        vol.Optional("trigger"): {vol.Optional("entity"): ENTITY, vol.Optional("state"): TEXT},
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
            vol.Optional("size"): vol.All(int, vol.Range(min=80, max=140)),
            vol.Optional("bg"): vol.In(["aubergine", "ocean", "braise", "foret", "noir", "custom", "halo", "image"]),
            **{vol.Optional(k): COLOR for k in ("halo_base", "halo_left", "halo_right")},
            **{
                vol.Optional(f"halo_{side}_{key}"): vol.All(int, vol.Range(min=0, max=150))
                for side in ("left", "right")
                for key in ("size", "power", "y")
            },
            **{vol.Optional(k): COLOR for k in ("bg_color", "bg_color2", "card_color", "text_color", "border_color", *ELEMENT_COLORS)},
            vol.Optional("image"): IMAGE,
            vol.Optional("nav"): vol.In(["bottom", "top", "left", "none"]),
            vol.Optional("orientation"): vol.In(["landscape", "portrait"]),
        },
        vol.Required("pages"): vol.All([PAGE], vol.Length(min=1)),
        vol.Optional("popups"): vol.All([POPUP], vol.Length(max=20)),
        vol.Optional("icons"): vol.All({ICON: SHAPE}, vol.Length(max=200)),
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
        domains = WIDGET_DOMAINS[widget["type"]]
        if entity and domains and entity.split(".")[0] not in domains:
            connection.send_error(msg["id"], "invalid", f"{entity} ne convient pas au widget {widget['type']}")
            return
    hub.profiles[profile["id"]] = profile
    await hub.async_save()
    await hub.async_refresh()
    for device_id in hub.devices:  # les listes « Page » et « Popup » suivent
        hub.set_telemetry(device_id, {})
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


@websocket_api.websocket_command({vol.Required("type"): "tabula/image_save", vol.Required("data"): str})
@websocket_api.require_admin
@websocket_api.async_response
@_with_hub
async def ws_image_save(hass, hub, connection, msg):
    try:
        image_id = await async_save_image(hass, msg["data"])
    except (ValueError, OSError) as err:
        connection.send_error(msg["id"], "invalid", f"Image refusée : {err}")
        return
    connection.send_result(msg["id"], {"id": image_id})


@websocket_api.websocket_command({vol.Required("type"): "tabula/image_get", vol.Required("image_id"): str})
@websocket_api.require_admin
@websocket_api.async_response
@_with_hub
async def ws_image_get(hass, hub, connection, msg):
    connection.send_result(msg["id"], {"data": await async_load_image(hass, msg["image_id"])})


def async_register(hass: HomeAssistant) -> None:
    for command in (
        ws_get,
        ws_pair_start,
        ws_device_update,
        ws_device_remove,
        ws_profile_save,
        ws_profile_delete,
        ws_settings_save,
        ws_image_save,
        ws_image_get,
    ):
        websocket_api.async_register_command(hass, command)
