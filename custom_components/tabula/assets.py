"""Images envoyées aux tablettes (elles n'ont aucun accès HTTP à HA) et historique des capteurs."""
from __future__ import annotations

import base64
import hashlib
import io
import logging
import re
from datetime import timedelta
from pathlib import Path

from PIL import Image

from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util

_LOGGER = logging.getLogger(__name__)

IMAGE_ID = re.compile(r"^[0-9a-f]{16}$")
MAX_UPLOAD = 6_000_000


def _folder(hass: HomeAssistant) -> Path:
    return Path(hass.config.path("tabula_images"))


def shrink(content: bytes, width: int) -> bytes:
    """JPEG de taille raisonnable : les vieilles tablettes n'ont pas à décoder du 4K."""
    with Image.open(io.BytesIO(content)) as image:
        image.thumbnail((width, width))
        out = io.BytesIO()
        image.convert("RGB").save(out, "JPEG", quality=82)
        return out.getvalue()


def _save(folder: Path, content: bytes) -> str:
    data = shrink(content, 1600)
    name = hashlib.sha256(data).hexdigest()[:16]
    folder.mkdir(exist_ok=True)
    (folder / f"{name}.jpg").write_bytes(data)
    return name


async def async_save_image(hass: HomeAssistant, encoded: str) -> str:
    content = base64.b64decode(encoded, validate=True)
    if len(content) > MAX_UPLOAD:
        raise ValueError("image trop lourde")
    return await hass.async_add_executor_job(_save, _folder(hass), content)


def _load(path: Path) -> str | None:
    try:
        return base64.b64encode(path.read_bytes()).decode()
    except OSError:
        return None


async def async_load_image(hass: HomeAssistant, image_id: str) -> str | None:
    if not IMAGE_ID.match(image_id):
        return None
    return await hass.async_add_executor_job(_load, _folder(hass) / f"{image_id}.jpg")


async def async_entity_picture(hass: HomeAssistant, entity_id: str) -> str | None:
    """Vue d'une caméra, d'une entité image, ou pochette d'un lecteur."""
    domain = entity_id.split(".")[0]
    try:
        if domain == "camera":
            from homeassistant.components.camera import async_get_image  # noqa: PLC0415

            content = (await async_get_image(hass, entity_id, timeout=10)).content
        else:
            component = hass.data.get("entity_components", {}).get(domain)
            entity = component.get_entity(entity_id) if component else None
            if entity is None:
                return None
            if domain == "image":
                content = await entity.async_image()
            else:
                content, _ = await entity.async_get_media_image()
        if not content:
            return None
        data = await hass.async_add_executor_job(shrink, content, 1000)
    except Exception as err:  # noqa: BLE001 - une caméra en panne ne doit rien casser
        _LOGGER.debug("Image de %s indisponible : %s", entity_id, err)
        return None
    return base64.b64encode(data).decode()


async def async_history(hass: HomeAssistant, entity_id: str, hours: int, points: int = 60) -> list[float]:
    """Valeurs rééchantillonnées à intervalles réguliers ; on/off devient 1/0."""
    if "recorder" not in hass.config.components:
        return []
    from homeassistant.components.recorder import get_instance, history  # noqa: PLC0415

    end = dt_util.utcnow()
    start = end - timedelta(hours=hours)
    result = await get_instance(hass).async_add_executor_job(
        lambda: history.state_changes_during_period(
            hass, start, end, entity_id, no_attributes=True, include_start_time_state=True
        )
    )
    samples = []
    for state in result.get(entity_id, []):
        value = {"on": 1.0, "off": 0.0}.get(state.state)
        if value is None:
            try:
                value = float(state.state)
            except ValueError:
                continue
        samples.append((state.last_updated.timestamp(), value))
    if not samples:
        return []
    step = (end - start).total_seconds() / (points - 1)
    values, index, current = [], 0, samples[0][1]
    for i in range(points):
        limit = start.timestamp() + i * step
        while index < len(samples) and samples[index][0] <= limit:
            current = samples[index][1]
            index += 1
        values.append(round(current, 2))
    return values
