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
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.helpers.storage import Store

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
    WIDGET_DOMAINS,
)


class ActionError(Exception):
    """Commande refusée ; le message est un code compris par la tablette."""


def iter_widgets(profile: dict):
    """Tous les widgets d'un profil, y compris ceux des groupes."""
    for page in profile.get("pages", []):
        for col in page.get("cols", []):
            for widget in col:
                yield widget
                yield from widget.get("items", [])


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
        return {"s": state.state, "a": attrs}

    def entities_of(self, device_id: str) -> set[str]:
        return {w["entity"] for w in iter_widgets(self.profile_of(device_id)) if w.get("entity")}

    def config_message(self, device_id: str) -> dict:
        device = self.devices[device_id]
        return {
            "type": "config",
            "device": {"name": device["name"], "idle": device.get("idle", 0)},
            "profile": self.profile_of(device_id),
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

    async def async_action(self, device_id: str, message: dict) -> None:
        """La tablette désigne un widget, jamais une entité ni un service."""
        widget = next((w for w in iter_widgets(self.profile_of(device_id)) if w["id"] == message.get("widget")), None)
        if widget is None or not widget.get("entity"):
            raise ActionError("unknown_widget")
        perm = widget.get("perm", "cmd")
        if perm == "read":
            raise ActionError("forbidden")
        if perm == "pin":
            self._check_pin(device_id, message.get("pin"))
        entity_id = widget["entity"]
        domain = entity_id.split(".")[0]
        if domain not in WIDGET_DOMAINS.get(widget["type"], ()):
            raise ActionError("forbidden")
        state = self.hass.states.get(entity_id)
        if state is None or state.state == "unavailable":
            raise ActionError("unavailable")
        service_domain, service, data = build_call(
            widget["type"], domain, message.get("action"), message.get("data") or {}, state
        )
        try:
            await self.hass.services.async_call(
                service_domain, service, {**data, "entity_id": entity_id}, blocking=True
            )
        except Exception as err:  # l'erreur d'un appareil ne doit pas couper la tablette
            raise ActionError("failed") from err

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


def build_call(kind: str, domain: str, action: str, data: dict, state) -> tuple[str, str, dict]:
    """Traduit une action de widget en un service autorisé, avec des valeurs bornées."""

    def num(key: str, low: float, high: float) -> float:
        try:
            return max(low, min(high, float(data[key])))
        except (KeyError, TypeError, ValueError) as err:
            raise ActionError("bad_value") from err

    if kind == "light":
        if action == "toggle":
            return "light", "toggle", {}
        if action == "off":
            return "light", "turn_off", {}
        if action == "on":
            extra: dict = {}
            if "brightness" in data:
                extra["brightness_pct"] = round(num("brightness", 1, 100))
            if "kelvin" in data:
                extra["color_temp_kelvin"] = round(num("kelvin", 1500, 9000))
            elif "rgb" in data:
                rgb = data["rgb"]
                if not isinstance(rgb, list) or len(rgb) != 3:
                    raise ActionError("bad_value")
                extra["rgb_color"] = [max(0, min(255, int(v))) for v in rgb]
            return "light", "turn_on", extra
    elif kind in ("toggle", "scene") and action == "toggle":
        if domain in ("button", "input_button"):
            return domain, "press", {}
        if domain in ("scene", "script"):
            return domain, "turn_on", {}
        return domain, "toggle", {}
    elif kind == "cover":
        if action in ("open", "close", "stop"):
            return "cover", f"{action}_cover", {}
        if action == "position":
            return "cover", "set_cover_position", {"position": round(num("position", 0, 100))}
    elif kind == "climate":
        if action == "temperature":
            low = state.attributes.get("min_temp", 7)
            high = state.attributes.get("max_temp", 30)
            return "climate", "set_temperature", {"temperature": num("temperature", low, high)}
        if action == "mode" and data.get("mode") in state.attributes.get("hvac_modes", []):
            return "climate", "set_hvac_mode", {"hvac_mode": data["mode"]}
    elif kind == "fan":
        if action == "toggle":
            return "fan", "toggle", {}
        if action == "percentage":
            return "fan", "set_percentage", {"percentage": round(num("percentage", 0, 100))}
    raise ActionError("forbidden")
