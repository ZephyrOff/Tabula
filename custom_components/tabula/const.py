"""Constantes de Tabula."""

DOMAIN = "tabula"
PROTOCOL = 1
WS_URL = "/api/tabula/ws"
STATIC_URL = "/tabula_static"

PAIR_TTL = 300
PAIR_ATTEMPTS = 5
PIN_ATTEMPTS = 5
PIN_LOCK = 60

TOGGLE_DOMAINS = ("switch", "input_boolean", "light", "fan", "script", "scene", "button", "input_button", "automation")

# type de widget -> domaines acceptés pour l'entité principale (vide : libre ou sans entité)
WIDGET_DOMAINS = {
    "title": (),
    "group": (),
    "banner": (),
    "room": (),
    "shortcut": (),
    "pill": (),
    "notif": (),
    "clock": (),
    "battery": (),
    "lightall": (),
    "allscenes": (),
    "sensor": ("sensor", "binary_sensor", "input_number", "number"),
    "camera": ("camera", "image"),
    "light": ("light",),
    "strip": ("light",),
    "scene": ("scene", "script"),
    "toggle": TOGGLE_DOMAINS,
    "cover": ("cover",),
    "climate": ("climate",),
    "fan": ("fan",),
    "plug": ("switch", "input_boolean"),
    "vacuum": ("vacuum",),
    "media": ("media_player",),
    "remote": ("remote",),
    "app": ("remote", "media_player"),
    "source": ("media_player", "select", "input_select"),
}

# champs d'un widget qui désignent d'autres entités que la principale
ENTITY_KEYS = (
    "temp_entity",
    "light_entity",
    "power_entity",
    "weather_entity",
    "badge_entity",
    "angle_entity",
    "map_entity",
    "floor_entity",
    "start_entity",
)
ENTITY_LISTS = ("entities", "rooms")

GESTURES = ("tap", "hold", "double_tap")

# champs qui peuvent être un modèle Jinja, et widgets qui l'acceptent
TEMPLATE_TYPES = ("toggle", "pill", "notif", "title")
TEMPLATE_FIELDS = ("name", "secondary", "text")

# couleurs par élément : sur un widget ou dans le thème du profil
ELEMENT_COLORS = (
    "slider_color", "track_color", "button_color", "button_text_color",
    "active_color", "icon_color", "icon_bg",
)

REMOTE_COMMANDS = (
    "DPAD_UP", "DPAD_DOWN", "DPAD_LEFT", "DPAD_RIGHT", "DPAD_CENTER",
    "BACK", "HOME", "MENU", "SETTINGS", "MEDIA_PLAY_PAUSE",
)

# seuls ces attributs quittent le serveur
ATTRIBUTES = (
    "friendly_name",
    "unit_of_measurement",
    "device_class",
    "brightness",
    "rgb_color",
    "color_temp_kelvin",
    "min_color_temp_kelvin",
    "max_color_temp_kelvin",
    "supported_color_modes",
    "entity_id",
    "current_position",
    "current_temperature",
    "current_humidity",
    "humidity",
    "temperature",
    "min_temp",
    "max_temp",
    "target_temp_step",
    "hvac_modes",
    "hvac_action",
    "percentage",
    "percentage_step",
    "oscillating",
    "direction",
    "preset_mode",
    "preset_modes",
    "options",
    "media_title",
    "media_artist",
    "volume_level",
    "is_volume_muted",
    "source",
    "source_list",
    "battery_level",
    "fan_speed",
)

DEFAULT_PROFILE = {
    "id": "default",
    "name": "Famille",
    "style": {"accent": "#2196f3", "card": 45, "radius": 20},
    "pages": [
        {
            "id": "home",
            "name": "Accueil",
            "icon": "home",
            "nav": True,
            "maxWidth": 600,
            "align": "center",
            "cols": [
                [{"id": "w1", "type": "title", "name": "Bienvenue dans Tabula", "icon": "tablet-dashboard", "span": 12}],
            ],
        }
    ],
}

IDLE_OPTIONS = {"never": 0, "30s": 30, "1min": 60, "5min": 300, "15min": 900}

SIGNAL_UPDATE = f"{DOMAIN}_update"
SIGNAL_NEW_DEVICE = f"{DOMAIN}_new_device"
