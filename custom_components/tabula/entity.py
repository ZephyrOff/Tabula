"""Base des entités d'une tablette."""
from __future__ import annotations

from homeassistant.core import callback
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.dispatcher import async_dispatcher_connect
from homeassistant.helpers.entity import Entity

from .const import DOMAIN, SIGNAL_NEW_DEVICE, SIGNAL_UPDATE
from .hub import Hub


class TabletEntity(Entity):
    _attr_has_entity_name = True
    _attr_should_poll = False
    needs_connection = True

    def __init__(self, hub: Hub, device_id: str, key: str, name: str) -> None:
        self.hub = hub
        self.device_id = device_id
        self.key = key
        self._attr_name = name
        self._attr_unique_id = f"{device_id}_{key}"

    @property
    def device_info(self) -> DeviceInfo:
        device = self.hub.devices.get(self.device_id, {})
        return DeviceInfo(
            identifiers={(DOMAIN, self.device_id)},
            name=device.get("name", "Tablette"),
            manufacturer="Tabula",
            model=device.get("model"),
        )

    @property
    def value(self):
        return self.hub.telemetry.get(self.device_id, {}).get(self.key)

    @property
    def available(self) -> bool:
        if self.device_id not in self.hub.devices:
            return False
        return not self.needs_connection or self.device_id in self.hub.sessions

    async def command(self, name: str, value=None) -> None:
        await self.hub.async_command(self.device_id, name, value)

    async def async_added_to_hass(self) -> None:
        self.async_on_remove(
            async_dispatcher_connect(self.hass, f"{SIGNAL_UPDATE}_{self.device_id}", self._updated)
        )

    @callback
    def _updated(self) -> None:
        self.async_write_ha_state()


def setup_tablets(hass, entry, async_add_entities, factory) -> None:
    """Crée les entités des tablettes connues, puis de chaque nouvelle."""
    hub: Hub = hass.data[DOMAIN]

    @callback
    def add(device_id: str) -> None:
        async_add_entities(factory(hub, device_id))

    for device_id in hub.devices:
        add(device_id)
    entry.async_on_unload(async_dispatcher_connect(hass, SIGNAL_NEW_DEVICE, add))
