from homeassistant.components.binary_sensor import BinarySensorDeviceClass, BinarySensorEntity
from homeassistant.const import EntityCategory

from .entity import TabletEntity, setup_tablets


class Charging(TabletEntity, BinarySensorEntity):
    _attr_device_class = BinarySensorDeviceClass.BATTERY_CHARGING

    @property
    def is_on(self):
        return self.value


class Connectivity(TabletEntity, BinarySensorEntity):
    _attr_device_class = BinarySensorDeviceClass.CONNECTIVITY
    _attr_entity_category = EntityCategory.DIAGNOSTIC
    needs_connection = False

    @property
    def is_on(self):
        return self.device_id in self.hub.sessions


class DeviceAdmin(TabletEntity, BinarySensorEntity):
    _attr_entity_category = EntityCategory.DIAGNOSTIC

    @property
    def is_on(self):
        return self.value


async def async_setup_entry(hass, entry, async_add_entities):
    setup_tablets(hass, entry, async_add_entities, lambda hub, d: [
        Charging(hub, d, "charging", "En charge"),
        Connectivity(hub, d, "connected", "Connectée"),
        DeviceAdmin(hub, d, "admin", "Extinction d'écran autorisée"),
    ])
