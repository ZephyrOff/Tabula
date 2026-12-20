from homeassistant.components.sensor import SensorDeviceClass, SensorEntity, SensorStateClass
from homeassistant.const import PERCENTAGE, EntityCategory, UnitOfTemperature
from homeassistant.util import dt as dt_util

from .entity import TabletEntity, setup_tablets


class TabletSensor(TabletEntity, SensorEntity):
    def __init__(self, hub, device_id, key, name, device_class=None, unit=None, category=None):
        super().__init__(hub, device_id, key, name)
        self._attr_device_class = device_class
        self._attr_native_unit_of_measurement = unit
        self._attr_entity_category = category
        if unit:
            self._attr_state_class = SensorStateClass.MEASUREMENT

    @property
    def native_value(self):
        value = self.value
        if value is not None and self.key == "last_interaction":
            return dt_util.utc_from_timestamp(float(value))
        return value


async def async_setup_entry(hass, entry, async_add_entities):
    setup_tablets(hass, entry, async_add_entities, lambda hub, d: [
        TabletSensor(hub, d, "battery", "Batterie", SensorDeviceClass.BATTERY, PERCENTAGE),
        TabletSensor(hub, d, "battery_temperature", "Température batterie", SensorDeviceClass.TEMPERATURE,
                     UnitOfTemperature.CELSIUS, EntityCategory.DIAGNOSTIC),
        TabletSensor(hub, d, "page", "Page courante"),
        TabletSensor(hub, d, "last_interaction", "Dernière interaction", SensorDeviceClass.TIMESTAMP),
        TabletSensor(hub, d, "app_version", "Version de l'application", category=EntityCategory.DIAGNOSTIC),
    ])
