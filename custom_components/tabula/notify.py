from homeassistant.components.notify import NotifyEntity

from .entity import TabletEntity, setup_tablets


class TabletNotify(TabletEntity, NotifyEntity):
    def __init__(self, hub, device_id, key, name, icon):
        super().__init__(hub, device_id, key, name)
        self._attr_icon = icon

    async def async_send_message(self, message, title=None):
        await self.command(self.key, {"text": message[:500], "title": (title or "")[:100]})


async def async_setup_entry(hass, entry, async_add_entities):
    setup_tablets(hass, entry, async_add_entities, lambda hub, d: [
        TabletNotify(hub, d, "message", "Message", "mdi:message-alert"),
        TabletNotify(hub, d, "say", "Annonce vocale", "mdi:account-voice"),
    ])
