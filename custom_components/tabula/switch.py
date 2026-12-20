from homeassistant.components.switch import SwitchEntity

from .entity import TabletEntity, setup_tablets


class Screen(TabletEntity, SwitchEntity):
    _attr_icon = "mdi:tablet"

    @property
    def is_on(self):
        return self.value

    async def async_turn_on(self, **kwargs):
        await self.command("screen", True)

    async def async_turn_off(self, **kwargs):
        await self.command("screen", False)


async def async_setup_entry(hass, entry, async_add_entities):
    setup_tablets(hass, entry, async_add_entities, lambda hub, d: [Screen(hub, d, "screen", "Écran")])
