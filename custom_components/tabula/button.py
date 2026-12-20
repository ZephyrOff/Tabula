from homeassistant.components.button import ButtonEntity

from .entity import TabletEntity, setup_tablets


class Command(TabletEntity, ButtonEntity):
    def __init__(self, hub, device_id, key, name, icon):
        super().__init__(hub, device_id, key, name)
        self._attr_icon = icon

    async def async_press(self):
        await self.command(self.key)


async def async_setup_entry(hass, entry, async_add_entities):
    setup_tablets(hass, entry, async_add_entities, lambda hub, d: [
        Command(hub, d, "reload", "Recharger", "mdi:refresh"),
        Command(hub, d, "ring", "Faire sonner", "mdi:bell-ring"),
    ])
