from homeassistant.components.number import NumberEntity
from homeassistant.const import PERCENTAGE

from .entity import TabletEntity, setup_tablets


class TabletNumber(TabletEntity, NumberEntity):
    _attr_native_min_value = 0
    _attr_native_max_value = 100
    _attr_native_step = 1
    _attr_native_unit_of_measurement = PERCENTAGE

    def __init__(self, hub, device_id, key, name, icon):
        super().__init__(hub, device_id, key, name)
        self._attr_icon = icon

    @property
    def native_value(self):
        return self.value

    async def async_set_native_value(self, value):
        await self.command(self.key, int(value))


async def async_setup_entry(hass, entry, async_add_entities):
    setup_tablets(hass, entry, async_add_entities, lambda hub, d: [
        TabletNumber(hub, d, "brightness", "Luminosité", "mdi:brightness-6"),
        TabletNumber(hub, d, "volume_media", "Volume média", "mdi:volume-high"),
        TabletNumber(hub, d, "volume_notification", "Volume notifications", "mdi:bell"),
    ])
