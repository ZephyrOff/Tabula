"""Traduit une demande de la tablette en appels de services, d'après le widget enregistré."""
from __future__ import annotations

import json
import re

from homeassistant.core import HomeAssistant
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er

from .const import GESTURES, REMOTE_COMMANDS, WIDGET_DOMAINS

Call = tuple[str, str, dict]

# « Plus d'infos » : les commandes proposées dépendent du domaine de l'entité, pas du widget
MORE_KINDS = {
    "light": "light",
    "cover": "cover",
    "climate": "climate",
    "fan": "fan",
    "media_player": "media",
    "vacuum": "vacuum",
    "scene": "toggle",
    "script": "toggle",
    "switch": "toggle",
    "input_boolean": "toggle",
    "button": "toggle",
    "input_button": "toggle",
    "select": "select",
    "input_select": "select",
}


class ActionError(Exception):
    """Commande refusée ; le message est un code compris par la tablette."""


def _number(data: dict, key: str, low: float, high: float) -> float:
    try:
        return max(low, min(high, float(data[key])))
    except (KeyError, TypeError, ValueError) as err:
        raise ActionError("bad_value") from err


def _state(hass: HomeAssistant, entity_id: str | None):
    state = hass.states.get(entity_id) if entity_id else None
    if state is None or state.state == "unavailable":
        raise ActionError("unavailable")
    return state


def _toggle(entity_id: str) -> Call:
    domain = entity_id.split(".")[0]
    if domain in ("button", "input_button"):
        return domain, "press", {"entity_id": entity_id}
    if domain in ("scene", "script"):
        return domain, "turn_on", {"entity_id": entity_id}
    if domain == "cover":
        return domain, "toggle", {"entity_id": entity_id}
    return "homeassistant", "toggle", {"entity_id": entity_id}


def more_info_entity(widget: dict, gesture: str) -> str | None:
    """Entité montrée par « Plus d'infos » : celle de l'action, sinon celle du widget."""
    config = widget.get(f"{gesture}_action") or {} if gesture in GESTURES else {}
    if config.get("action") == "more-info" and config.get("entity"):
        return config["entity"]
    return widget.get("entity") or widget.get("light_entity") or widget.get("temp_entity")


def light_targets(hass: HomeAssistant, widget: dict) -> list[str]:
    """Lumières qu'un widget a le droit de commander (les membres d'un groupe compris)."""
    if widget["type"] == "lightall":
        return [e for e in widget.get("entities", []) if e.startswith("light.")]
    main = widget.get("entity")
    if not main:
        return []
    state = hass.states.get(main)
    members = state.attributes.get("entity_id", []) if state else []
    chosen = [m.get("entity", "") for m in widget.get("members", [])]
    return [main, *[e for e in [*members, *chosen] if e.startswith("light.")]]


def _light(hass: HomeAssistant, widget: dict, action: str, data: dict) -> list[Call]:
    allowed = light_targets(hass, widget)
    if wanted := data.get("target"):
        if wanted not in allowed:
            raise ActionError("forbidden")
        targets = [wanted]
    elif widget["type"] == "lightall":
        targets = allowed
    else:
        targets = allowed[:1]
    if not targets:
        raise ActionError("unavailable")
    if action == "toggle":
        if len(targets) == 1:
            return [("light", "toggle", {"entity_id": targets[0]})]
        any_on = any((s := hass.states.get(e)) and s.state == "on" for e in targets)
        return [("light", "turn_off" if any_on else "turn_on", {"entity_id": targets})]
    if action == "off":
        return [("light", "turn_off", {"entity_id": targets})]
    if action != "on":
        raise ActionError("forbidden")
    extra: dict = {}
    if "brightness" in data:
        extra["brightness_pct"] = round(_number(data, "brightness", 1, 100))
    if "kelvin" in data:
        extra["color_temp_kelvin"] = round(_number(data, "kelvin", 1500, 9000))
    elif "rgb" in data:
        rgb = data["rgb"]
        if not isinstance(rgb, list) or len(rgb) != 3:
            raise ActionError("bad_value")
        extra["rgb_color"] = [max(0, min(255, int(v))) for v in rgb]
    return [("light", "turn_on", {**extra, "entity_id": targets})]


def z2m_name(hass: HomeAssistant, widget: dict) -> str:
    """Nom Zigbee2MQTT d'une bande LED : celui saisi, sinon le nom de son appareil."""
    if widget.get("topic"):
        return widget["topic"]
    entry = er.async_get(hass).async_get(widget.get("entity", ""))
    device = dr.async_get(hass).async_get(entry.device_id) if entry and entry.device_id else None
    if device is None:
        raise ActionError("unavailable")
    return device.name_by_user or device.name


def resample(colors: list[str], count: int) -> list[str]:
    """Répartit les couleurs des points sur `count` segments, par interpolation linéaire."""
    if count == len(colors):
        return colors
    rgb = [[int(c[i : i + 2], 16) for i in (1, 3, 5)] for c in colors]
    out = []
    for i in range(count):
        position = i * (len(rgb) - 1) / max(count - 1, 1)
        low = int(position)
        high = min(low + 1, len(rgb) - 1)
        part = position - low
        out.append("#" + "".join(f"{round(a + (b - a) * part):02x}" for a, b in zip(rgb[low], rgb[high])))
    return out


def _segments(hass: HomeAssistant, widget: dict, points: int) -> int:
    """Nombre de segments réels : réglé, sinon déduit de la longueur (Aqara), sinon un par point."""
    if count := widget.get("segments"):
        return count
    if widget.get("device_type") == "aqara":
        length = hass.states.get(f"number.{widget['entity'].split('.')[1]}_length")
        try:
            return max(2, min(50, round(float(length.state) * 5)))  # 5 segments par mètre
        except (AttributeError, ValueError):
            pass
    return points


def _gradient(hass: HomeAssistant, widget: dict, data: dict) -> list[Call]:
    # seulement le bandeau du widget lui-même, jamais un membre ni une autre entité
    if widget["type"] != "strip" and not (widget["type"] == "light" and widget.get("gradient")):
        raise ActionError("forbidden")
    if data.get("target") or (data.get("more") and more_info_entity(widget, str(data["more"])) != widget.get("entity")):
        raise ActionError("forbidden")
    if not widget.get("entity"):
        raise ActionError("unknown_widget")
    colors = data.get("colors")
    if (
        not isinstance(colors, list)
        or not 2 <= len(colors) <= 50
        or not all(isinstance(c, str) and re.fullmatch(r"#[0-9a-fA-F]{6}", c) for c in colors)
    ):
        raise ActionError("bad_value")
    name = z2m_name(hass, widget)
    if "#" in name or "+" in name:
        raise ActionError("forbidden")
    colors = resample(colors, _segments(hass, widget, len(colors)))
    if widget.get("device_type") == "aqara":
        payload = {
            "segment_colors": [
                {"segment": i + 1, "color": {"r": int(c[1:3], 16), "g": int(c[3:5], 16), "b": int(c[5:7], 16)}}
                for i, c in enumerate(colors)
            ]
        }
    else:
        payload = {"gradient": colors}
    return [("mqtt", "publish", {"topic": f"zigbee2mqtt/{name}/set", "payload": json.dumps(payload)})]


def _gesture(hass: HomeAssistant, widget: dict, data: dict) -> list[Call]:
    """Action personnalisée : tout vient de la configuration, rien de la tablette."""
    config = widget.get(f"{data.get('gesture')}_action") or {}
    action = config.get("action")
    if action == "toggle":
        if config.get("entity"):
            return [_toggle(config["entity"])]
        if widget["type"] == "lightall":
            return _light(hass, widget, "toggle", {})
        entity = widget.get("entity") or widget.get("light_entity")
        if not entity:
            raise ActionError("unknown_widget")
        _state(hass, entity)
        return [_toggle(entity)]
    if action != "perform-action":
        raise ActionError("forbidden")
    service = str(config.get("service", ""))
    if not re.fullmatch(r"[a-z0-9_]+\.[a-z0-9_]+", service):
        raise ActionError("bad_value")
    domain, name = service.split(".")
    payload = dict(config.get("data") or {})
    if target := config.get("target"):
        payload["entity_id"] = target
    return [(domain, name, payload)]


def build_calls(hass: HomeAssistant, widget: dict, action: str, data: dict) -> list[Call]:
    """Liste des services à appeler, avec des valeurs bornées et des cibles imposées."""
    if action == "gesture":
        return _gesture(hass, widget, data)

    if action == "gradient":
        return _gradient(hass, widget, data)

    if more := data.get("more"):
        entity = more_info_entity(widget, str(more))
        kind = MORE_KINDS.get((entity or "").split(".")[0])
        if not kind:
            raise ActionError("forbidden")
        # un groupe de lumières vu par « Plus d'infos » : on commande l'entité affichée
        widget = {**widget, "type": kind, "entity": entity}
    kind = widget["type"]

    if kind in ("light", "lightall", "strip"):
        return _light(hass, widget, action, data)
    if kind == "room" and action == "light" and widget.get("light_entity"):
        _state(hass, widget["light_entity"])
        return [_toggle(widget["light_entity"])]
    if kind == "allscenes" and action == "scene":
        if data.get("entity") not in widget.get("entities", []):
            raise ActionError("forbidden")
        return [_toggle(data["entity"])]

    entity = widget.get("entity")
    if not entity:
        raise ActionError("unknown_widget")
    domain = entity.split(".")[0]
    if not data.get("more") and domain not in WIDGET_DOMAINS.get(kind, ()):
        raise ActionError("unknown_widget")
    state = _state(hass, entity)
    target = {"entity_id": entity}

    if kind in ("toggle", "scene", "plug") and action == "toggle":
        return [_toggle(entity)]
    if kind == "select" and action == "option":
        return _option(hass, entity, data.get("option"))
    if kind == "cover":
        if action in ("open", "close", "stop"):
            return [("cover", f"{action}_cover", target)]
        if action == "position":
            return [("cover", "set_cover_position", {**target, "position": round(_number(data, "position", 0, 100))})]
    if kind == "climate":
        if action == "temperature":
            low = state.attributes.get("min_temp", 7)
            high = state.attributes.get("max_temp", 30)
            return [("climate", "set_temperature", {**target, "temperature": _number(data, "temperature", low, high)})]
        if action == "mode" and data.get("mode") in state.attributes.get("hvac_modes", []):
            return [("climate", "set_hvac_mode", {**target, "hvac_mode": data["mode"]})]
    if kind == "fan":
        if action == "toggle":
            return [("fan", "toggle", target)]
        if action == "percentage":
            return [("fan", "set_percentage", {**target, "percentage": round(_number(data, "percentage", 0, 100))})]
        if action == "oscillate":
            return [("fan", "oscillate", {**target, "oscillating": not state.attributes.get("oscillating")})]
        if action == "direction" and data.get("direction") in ("forward", "reverse"):
            return [("fan", "set_direction", {**target, "direction": data["direction"]})]
        if action == "preset" and data.get("preset") in state.attributes.get("preset_modes", []):
            return [("fan", "set_preset_mode", {**target, "preset_mode": data["preset"]})]
        if action == "angle":
            return _option(hass, widget.get("angle_entity"), data.get("option"))
    if kind == "vacuum":
        if action == "start":
            if script := widget.get("start_entity"):
                return [_toggle(script)]
            return [("vacuum", "start", target)]
        if action in ("pause", "locate"):
            return [("vacuum", action, target)]
        if action == "dock":
            return [("vacuum", "return_to_base", target)]
        if action == "room" and data.get("entity") in widget.get("rooms", []):
            return [_toggle(data["entity"])]
        if action == "floor":
            return _option(hass, widget.get("floor_entity"), data.get("option"))
    if kind == "media":
        simple = {"play_pause": "media_play_pause", "previous": "media_previous_track", "next": "media_next_track"}
        if action in simple:
            return [("media_player", simple[action], target)]
        if action == "power":
            return [("media_player", "toggle", target)]
        if action == "mute":
            muted = not state.attributes.get("is_volume_muted")
            return [("media_player", "volume_mute", {**target, "is_volume_muted": muted})]
        if action == "volume":
            return [("media_player", "volume_set", {**target, "volume_level": _number(data, "volume", 0, 100) / 100})]
        if action == "source" and data.get("source") in state.attributes.get("source_list", []):
            return [("media_player", "select_source", {**target, "source": data["source"]})]
    if kind == "remote" and action == "key" and data.get("command") in REMOTE_COMMANDS:
        return [("remote", "send_command", {**target, "command": data["command"]})]
    if kind == "app" and action == "launch" and widget.get("activity"):
        if domain == "remote":
            return [("remote", "turn_on", {**target, "activity": widget["activity"]})]
        media = {"media_content_type": "app", "media_content_id": widget["activity"]}
        return [("media_player", "play_media", {**target, **media})]
    if kind == "source" and action == "select" and widget.get("source"):
        if domain == "media_player":
            return [("media_player", "select_source", {**target, "source": widget["source"]})]
        return _option(hass, entity, widget["source"])
    raise ActionError("forbidden")


def _option(hass: HomeAssistant, entity_id: str | None, option) -> list[Call]:
    state = _state(hass, entity_id)
    if option not in state.attributes.get("options", []):
        raise ActionError("bad_value")
    return [(entity_id.split(".")[0], "select_option", {"entity_id": entity_id, "option": option})]
