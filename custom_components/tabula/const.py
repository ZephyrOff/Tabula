"""Constantes de Tabula."""

DOMAIN = "tabula"
PROTOCOL = 1
WS_URL = "/api/tabula/ws"
STATIC_URL = "/tabula_static"

PAIR_TTL = 300
PAIR_ATTEMPTS = 5
PIN_ATTEMPTS = 5
PIN_LOCK = 60

# type de widget -> domaines d'entité acceptés
WIDGET_DOMAINS = {
    "title": (),
    "group": (),
    "light": ("light",),
    "toggle": ("switch", "input_boolean", "light", "fan", "script", "scene", "button", "input_button"),
    "cover": ("cover",),
    "climate": ("climate",),
    "fan": ("fan",),
    "sensor": ("sensor", "binary_sensor"),
    "scene": ("scene", "script"),
}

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
    "current_position",
    "current_temperature",
    "temperature",
    "min_temp",
    "max_temp",
    "target_temp_step",
    "hvac_modes",
    "hvac_action",
    "percentage",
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
