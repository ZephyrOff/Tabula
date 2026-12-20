"""État de Tabula : tablettes, profils, appairage, droits et commandes."""
from __future__ import annotations

import base64
import copy
import hashlib
import hmac
import secrets
import ssl
import time
from typing import Any

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec

from homeassistant.core import HomeAssistant, callback
from homeassistant.exceptions import TemplateError
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.helpers.storage import Store
from homeassistant.helpers.template import Template

from .actions import ActionError, build_calls, more_info_entity
from .assets import async_entity_picture, async_history, async_load_image
from .const import (
    ATTRIBUTES,
    DEFAULT_PROFILE,
    DOMAIN,
    PAIR_ATTEMPTS,
    PAIR_TTL,
    PIN_ATTEMPTS,
    PIN_LOCK,
    SIGNAL_NEW_DEVICE,
    SIGNAL_UPDATE,
    ENTITY_KEYS,
    ENTITY_LISTS,
    GESTURES,
    TEMPLATE_FIELDS,
    TEMPLATE_TYPES,
)

TEMPLATE_ERROR = "Erreur de modèle"


def iter_widgets(profile: dict):
    """Tous les widgets d'un profil : pages et popups, groupes compris."""
    for page in [*profile.get("pages", []), *profile.get("popups", [])]:
        for col in page.get("cols", []):
            for widget in col:
                yield widget
                yield from widget.get("items", [])


def widget_entities(widget: dict) -> set[str]:
    """Toutes les entités dont l'affichage d'un widget dépend."""
    found = {widget.get(k) for k in ("entity", *ENTITY_KEYS)}
    for key in ENTITY_LISTS:
        found.update(widget.get(key, []))
    found.add((widget.get("visible") or {}).get("entity"))
    found.update(m.get("entity") for m in widget.get("members", []))
    found.update((widget.get(f"{g}_action") or {}).get("entity") for g in GESTURES)
    found.update(r.get("entity") for r in widget.get("rules", []))
    return {e for e in found if e}


def iter_templates(profile: dict):
    """Les champs de texte écrits sous forme de modèle : (widget, champ, source)."""
    for widget in iter_widgets(profile):
        if widget.get("type") in TEMPLATE_TYPES:
            for field in TEMPLATE_FIELDS:
                source = widget.get(field, "")
                if "{{" in source or "{%" in source:
                    yield widget, field, source


def widget_images(profile: dict) -> set[str]:
    images = {w.get("image") for w in iter_widgets(profile)}
    images.add(profile.get("style", {}).get("image"))
    return {i for i in images if i}


def verify_signature(public_key: str, signature: str, message: str) -> bool:
    try:
        key = serialization.load_der_public_key(base64.b64decode(public_key))
        if not isinstance(key, ec.EllipticCurvePublicKey):
            return False
        key.verify(base64.b64decode(signature), message.encode(), ec.ECDSA(hashes.SHA256()))
        return True
    except (InvalidSignature, ValueError, TypeError):
        return False


def _hash_pin(pin: str, salt: str) -> str:
    return hashlib.pbkdf2_hmac("sha256", pin.encode(), bytes.fromhex(salt), 200_000).hex()


class Hub:
    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self._store: Store = Store(hass, 1, DOMAIN)
        self.data: dict[str, Any] = {}
        self.sessions: dict[str, Any] = {}
        self.telemetry: dict[str, dict] = {}
        self._pairing: dict | None = None
        self._pin_failures: dict[str, list] = {}

    async def async_load(self) -> None:
        self.data = await self._store.async_load() or {}
        self.data.setdefault("devices", {})
        self.data.setdefault("profiles", {"default": copy.deepcopy(DEFAULT_PROFILE)})
        self.data.setdefault("pin", None)
        self.data.setdefault("ca", "")

    async def async_save(self) -> None:
        await self._store.async_save(self.data)

    @property
    def devices(self) -> dict[str, dict]:
        return self.data["devices"]

    @property
    def profiles(self) -> dict[str, dict]:
        return self.data["profiles"]

    def profile_of(self, device_id: str) -> dict:
        wanted = self.devices[device_id].get("profile")
        return self.profiles.get(wanted) or next(iter(self.profiles.values()))

    # ---------- appairage ----------

    def start_pairing(self) -> dict:
        code = f"{secrets.randbelow(10**8):08d}"
        self._pairing = {"code": code, "expires": time.time() + PAIR_TTL, "attempts": 0}
        return {"code": code, "ttl": PAIR_TTL}

    async def async_pair(self, message: dict, nonce: str) -> str:
        pairing = self._pairing
        if not pairing or time.time() > pairing["expires"]:
            raise ActionError("no_pairing")
        code = str(message.get("code", ""))
        public_key = str(message.get("public_key", ""))
        if not hmac.compare_digest(code.encode(), pairing["code"].encode()):
            pairing["attempts"] += 1
            if pairing["attempts"] >= PAIR_ATTEMPTS:
                self._pairing = None
            raise ActionError("bad_code")
        if not verify_signature(public_key, message.get("signature", ""), f"tabula-pair-v1|{code}|{nonce}"):
            raise ActionError("bad_signature")
        self._pairing = None
        device_id = secrets.token_hex(8)
        self.devices[device_id] = {
            "name": str(message.get("name") or "Tablette")[:60],
            "model": str(message.get("model") or "Android")[:60],
            "public_key": public_key,
            "profile": next(iter(self.profiles)),
            "idle": 0,
        }
        await self.async_save()
        async_dispatcher_send(self.hass, SIGNAL_NEW_DEVICE, device_id)
        return device_id

    def authenticate(self, message: dict, nonce: str) -> str:
        device_id = str(message.get("device_id", ""))
        device = self.devices.get(device_id)
        if not device or not verify_signature(
            device["public_key"], message.get("signature", ""), f"tabula-auth-v1|{device_id}|{nonce}"
        ):
            raise ActionError("unauthorized")
        return device_id

    async def async_remove_device(self, device_id: str) -> None:
        if device_id not in self.devices:
            return
        del self.devices[device_id]
        self.telemetry.pop(device_id, None)
        if session := self.sessions.pop(device_id, None):
            await session.async_close()
        registry = dr.async_get(self.hass)
        if entry := registry.async_get_device(identifiers={(DOMAIN, device_id)}):
            registry.async_remove_device(entry.id)
        await self.async_save()

    # ---------- configuration envoyée aux tablettes ----------

    @callback
    def entity_state(self, entity_id: str) -> dict | None:
        state = self.hass.states.get(entity_id)
        if state is None:
            return None
        attrs = {}
        for key in ATTRIBUTES:
            if (value := state.attributes.get(key)) is not None:
                attrs[key] = list(value) if isinstance(value, (list, tuple, set)) else value
        return {"s": state.state, "a": attrs, "c": int(state.last_changed.timestamp())}

    def entities_of(self, device_id: str) -> set[str]:
        found: set[str] = set()
        profile = self.profile_of(device_id)
        for widget in iter_widgets(profile):
            found |= widget_entities(widget)
        # les entités qui ouvrent un popup
        found.update(e for p in profile.get("popups", []) if (e := (p.get("trigger") or {}).get("entity")))
        # les membres des groupes de lumières, pour la liste dépliable
        for entity_id in [e for e in found if e.startswith("light.")]:
            if state := self.hass.states.get(entity_id):
                found.update(state.attributes.get("entity_id", []))
        return found

    @callback
    def render(self, source: str) -> str:
        try:
            return str(Template(source, self.hass).async_render(parse_result=False)).strip()
        except TemplateError:
            return TEMPLATE_ERROR

    def config_message(self, device_id: str) -> dict:
        device = self.devices[device_id]
        # la tablette reçoit le texte calculé, jamais le modèle
        profile = copy.deepcopy(self.profile_of(device_id))
        for widget, field, source in list(iter_templates(profile)):
            widget[field] = self.render(source)
        return {
            "type": "config",
            "device": {"name": device["name"], "idle": device.get("idle", 0)},
            "profile": profile,
            "states": {e: self.entity_state(e) for e in self.entities_of(device_id)},
        }

    async def async_refresh(self, device_id: str | None = None) -> None:
        for dev, session in list(self.sessions.items()):
            if device_id in (None, dev):
                await session.async_send_config()

    # ---------- commandes venant d'une tablette ----------

    def _check_pin(self, device_id: str, pin: str | None) -> None:
        stored = self.data.get("pin")
        if not stored:
            raise ActionError("no_pin_set")
        failures = self._pin_failures.setdefault(device_id, [0, 0.0])
        if time.time() < failures[1]:
            raise ActionError("locked")
        if pin is None:
            raise ActionError("pin_required")
        if not hmac.compare_digest(_hash_pin(str(pin), stored["salt"]), stored["hash"]):
            failures[0] += 1
            if failures[0] >= PIN_ATTEMPTS:
                failures[:] = [0, time.time() + PIN_LOCK]
                raise ActionError("locked")
            raise ActionError("bad_pin")
        failures[0] = 0

    async def async_set_pin(self, pin: str) -> None:
        if pin:
            salt = secrets.token_hex(16)
            self.data["pin"] = {"salt": salt, "hash": await self.hass.async_add_executor_job(_hash_pin, pin, salt)}
        else:
            self.data["pin"] = None
        await self.async_save()

    def _widget(self, device_id: str, widget_id) -> dict:
        widget = next((w for w in iter_widgets(self.profile_of(device_id)) if w["id"] == widget_id), None)
        if widget is None:
            raise ActionError("unknown_widget")
        return widget

    async def async_action(self, device_id: str, message: dict) -> None:
        """La tablette désigne un widget, jamais une entité libre ni un service."""
        widget = self._widget(device_id, message.get("widget"))
        perm = widget.get("perm", "cmd")
        if perm == "read":
            raise ActionError("forbidden")
        if perm == "pin":
            self._check_pin(device_id, message.get("pin"))
        data = message.get("data")
        calls = build_calls(self.hass, widget, str(message.get("action")), data if isinstance(data, dict) else {})
        try:
            for domain, service, payload in calls:
                await self.hass.services.async_call(domain, service, payload, blocking=True)
        except Exception as err:  # l'erreur d'un appareil ne doit pas couper la tablette
            raise ActionError("failed") from err

    # ---------- ce qu'une tablette peut demander à voir ----------

    async def async_request(self, device_id: str, message: dict) -> dict | None:
        """Image du profil, vue caméra, pochette ou historique : toujours limités au profil."""
        kind = message.get("type")
        if kind == "image":
            image_id = str(message.get("id", ""))
            if image_id not in widget_images(self.profile_of(device_id)):
                return None
            return {"type": "image", "id": image_id, "data": await async_load_image(self.hass, image_id)}
        widget = self._widget(device_id, message.get("widget"))
        if kind == "picture":
            entity_id = widget.get("map_entity" if widget["type"] == "vacuum" else "entity")
            if message.get("more"):
                entity_id = more_info_entity(widget, str(message["more"]))
            if not entity_id or entity_id.split(".")[0] not in ("camera", "image", "media_player"):
                return None
            data = await async_entity_picture(self.hass, entity_id)
            return {"type": "picture", "widget": widget["id"], "entity_id": entity_id, "data": data}
        if message.get("more"):
            entity_id = more_info_entity(widget, str(message["more"]))
        else:
            entity_id = widget.get("power_entity" if widget["type"] == "plug" else "entity")
        if not entity_id:
            return None
        values = await async_history(self.hass, entity_id, int(widget.get("hours", 24)))
        return {"type": "history", "widget": widget["id"], "entity_id": entity_id, "values": values}

    def icon_shape(self, name: str) -> dict | None:
        """Dessin d'une icône de pack, s'il a été relevé dans l'un des profils."""
        return next((s for p in self.profiles.values() if (s := p.get("icons", {}).get(name))), None)

    @callback
    def set_telemetry(self, device_id: str, data: dict) -> None:
        self.telemetry.setdefault(device_id, {}).update(data)
        async_dispatcher_send(self.hass, f"{SIGNAL_UPDATE}_{device_id}")

    async def async_command(self, device_id: str, name: str, value: Any = None) -> None:
        if session := self.sessions.get(device_id):
            await session.async_send({"type": "command", "name": name, "value": value})

    def certificate_fingerprint(self) -> str | None:
        """Empreinte du certificat que HA sert lui-même, pour comparaison à l'appairage."""
        path = getattr(self.hass.http, "ssl_certificate", None)
        if not path:
            return None
        try:
            with open(path, encoding="ascii", errors="ignore") as file:
                pem = file.read()
            end = "-----END CERTIFICATE-----"
            first = pem[pem.index("-----BEGIN CERTIFICATE-----") : pem.index(end) + len(end)]
            return hashlib.sha256(ssl.PEM_cert_to_DER_cert(first)).hexdigest().upper()
        except (OSError, ValueError):
            return None

