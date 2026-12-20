from homeassistant.components.select import SelectEntity

from .const import IDLE_OPTIONS
from .entity import TabletEntity, setup_tablets


def _unique(items):
    """{libellé: id}, les libellés en double sont distingués par leur identifiant."""
    result = {}
    for ident, name in items:
        result[name if name not in result else f"{name} ({ident})"] = ident
    return result


class PageSelect(TabletEntity, SelectEntity):
    _attr_icon = "mdi:view-dashboard"

    def _pages(self):
        return _unique((p["id"], p["name"]) for p in self.hub.profile_of(self.device_id)["pages"])

    @property
    def options(self):
        return list(self._pages())

    @property
    def current_option(self):
        current = self.hub.telemetry.get(self.device_id, {}).get("page")
        return next((name for name in self._pages() if name == current), None)

    async def async_select_option(self, option):
        await self.command("page", self._pages()[option])


class PopupSelect(TabletEntity, SelectEntity):
    """Ouvre (ou ferme) un popup sur la tablette, par exemple depuis une automatisation."""

    _attr_icon = "mdi:dock-window"
    NONE = "Aucun"

    def _popups(self):
        popups = self.hub.profile_of(self.device_id).get("popups", [])
        return {self.NONE: "", **_unique((p["id"], p["name"]) for p in popups)}

    @property
    def options(self):
        return list(self._popups())

    @property
    def current_option(self):
        current = self.hub.telemetry.get(self.device_id, {}).get("popup") or self.NONE
        return current if current in self._popups() else self.NONE

    async def async_select_option(self, option):
        await self.command("popup", self._popups()[option])


class ProfileSelect(TabletEntity, SelectEntity):
    _attr_icon = "mdi:account-switch"
    needs_connection = False

    def _profiles(self):
        return _unique((i, p["name"]) for i, p in self.hub.profiles.items())

    @property
    def options(self):
        return list(self._profiles())

    @property
    def current_option(self):
        current = self.hub.profile_of(self.device_id)["id"]
        return next((name for name, ident in self._profiles().items() if ident == current), None)

    async def async_select_option(self, option):
        self.hub.devices[self.device_id]["profile"] = self._profiles()[option]
        await self.hub.async_save()
        await self.hub.async_refresh(self.device_id)
        self.async_write_ha_state()


class IdleSelect(TabletEntity, SelectEntity):
    _attr_icon = "mdi:timer-sand"
    _attr_options = list(IDLE_OPTIONS)
    needs_connection = False

    @property
    def current_option(self):
        seconds = self.hub.devices.get(self.device_id, {}).get("idle", 0)
        return next((name for name, value in IDLE_OPTIONS.items() if value == seconds), None)

    async def async_select_option(self, option):
        self.hub.devices[self.device_id]["idle"] = IDLE_OPTIONS[option]
        await self.hub.async_save()
        await self.hub.async_refresh(self.device_id)
        self.async_write_ha_state()


async def async_setup_entry(hass, entry, async_add_entities):
    setup_tablets(hass, entry, async_add_entities, lambda hub, d: [
        PageSelect(hub, d, "page_select", "Page affichée"),
        PopupSelect(hub, d, "popup_select", "Popup"),
        ProfileSelect(hub, d, "profile", "Profil"),
        IdleSelect(hub, d, "idle", "Mise en veille"),
    ])
