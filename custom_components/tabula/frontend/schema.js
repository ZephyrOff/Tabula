// Catalogue des widgets : palette, réglages de l'éditeur et actions par défaut.
// L'application Android applique les mêmes valeurs par défaut.

const TOGGLES = ["switch", "input_boolean", "light", "fan", "script", "scene", "button", "input_button", "automation"];
export const SPANS = [[12, "Pleine"], [9, "Trois quarts"], [8, "Deux tiers"], [6, "Moitié"], [4, "Tiers"], [3, "Quart"]];

// champ : [clé, libellé, genre, options]
const F = {
  image: (label) => ["image", label, "image"],
  graph: [["graph", "Courbe en fond", "bool", false], ["graph_color", "Couleur de la courbe", "color"], ["graph_style", "Tracé de la courbe", "select", [["full", "Avancé (tous les détails)"], ["smooth", "Lissé"]]], ["graph_opacity", "Opacité de la courbe (%)", "range", [5, 100, 55]], ["hours", "Durée de la courbe", "number", [[6, "6 h"], [12, "12 h"], [24, "24 h"], [72, "3 jours"], [168, "7 jours"]]]],
  color: ["color", "Couleur", "color"],
  members: [["members", "Membres (double appui pour les afficher)", "members"], ["expand", "Flèche pour déplier", "bool", true], ["members_bg", "Fond du volet des membres", "color"]],
  swap: ["swap", "Inverser texte principal et secondaire", "bool", false],
  gradient: (when) => [
    ["points", "Points de couleur", "range", [2, 9, 5], when],
    ["device_type", "Type de bande (Zigbee2MQTT)", "select", [["hue", "Philips Hue Gradient"], ["aqara", "Aqara T1"]], when],
    ["segments", "Segments réels (vide : un par point ; Aqara : selon la longueur)", "int", [2, 50], when],
    ["topic", "Nom Zigbee2MQTT (si différent de l'appareil)", "text", undefined, when],
  ],
  buttons: ["button_size", "Taille des boutons (%)", "range", [70, 160, 100]],
};

// n : nom, i : icône, cat : catégorie, d : domaines de l'entité principale (absent : pas d'entité principale)
export const TYPES = {
  group: { n: "Carte groupe", i: "card-outline", cat: "Mise en page", name: "Titre (facultatif)", noIcon: true, f: [["background", "Fond de carte", "bool", true], ["gap", "Espacement entre les cartes", "range", [0, 30, 4]]], add: { items: [] } },
  title: { n: "Titre de section", i: "format-title", cat: "Mise en page", name: "Titre", add: { name: "Section", icon: "lightbulb" } },
  banner: { n: "Bannière", i: "image-outline", cat: "Mise en page", name: "Texte", noIcon: true,
    f: [F.image("Image"), ["shade", "Assombrir l'image (%)", "range", [0, 90, 0]], ["height", "Hauteur", "range", [80, 400, 148]],
      ["text_size", "Taille du texte", "range", [12, 80, 32]], ["text_color", "Couleur du texte", "color"],
      ["text_bg", "Fond derrière le texte", "color"], ["text_bg_opacity", "Opacité de ce fond (%)", "range", [0, 100, 60]],
      ["text_align", "Texte : position horizontale", "select", [["center", "Au centre"], ["left", "À gauche"], ["right", "À droite"]]],
      ["text_valign", "Texte : position verticale", "select", [["middle", "Au milieu"], ["top", "En haut"], ["bottom", "En bas"]]],
      ["text_shadow", "Ombre du texte", "bool", true]] },
  room: {
    n: "Bouton de pièce", i: "floor-plan", cat: "Navigation", name: "Nom de la pièce", add: { name: "Pièce", icon: "sofa", span: 6 },
    f: [["style", "Apparence", "select", [["band", "Bandeau"], ["card", "Grande carte avec ampoule"]]], F.image("Photo de la pièce"),
      ["temp_entity", "Température de la pièce", "entity", ["sensor"]], ["light_entity", "Lumière de la pièce", "entity", ["light", "switch"]], ["_page", "Ouvre la page", "page"]],
  },
  shortcut: { n: "Raccourci", i: "view-grid-plus-outline", cat: "Navigation", name: "Nom", add: { name: "Page", icon: "home", color: "#2196f3", span: 4 }, f: [F.color, ["_page", "Ouvre la page", "page"]] },
  pill: {
    n: "Pastille d'état", i: "label-outline", cat: "Informations", name: "Texte fixe (facultatif)", add: { kind: "state", span: 0 }, spans: [[0, "Selon le contenu"], ...SPANS],
    f: [["kind", "Information", "select", [["state", "État d'une entité"], ["presence", "Présence"], ["power", "Puissance totale"], ["open", "Portes et fenêtres"], ["battery", "Batterie la plus faible"]]],
      ["entity", "Entité", "entity", [], (w) => (w.kind || "state") === "state"],
      ["entities", "Entités suivies", "entities", ["person", "device_tracker", "sensor", "binary_sensor"], (w) => (w.kind || "state") !== "state"], F.color],
  },
  notif: { n: "Notification", i: "bell-outline", cat: "Informations", name: "Message", add: { name: "Poubelle à sortir", icon: "trash-can" }, f: [["badge_entity", "Valeur en étiquette", "entity", ["sensor", "input_number", "input_text"]], ["text", "Étiquette fixe", "template"]] },
  sensor: { n: "Capteur", i: "thermometer", cat: "Informations", d: ["sensor", "binary_sensor", "input_number", "number"], add: { graph: true, span: 6 }, f: [F.swap, ...F.graph, F.color] },
  clock: { n: "Heure et météo", i: "clock-outline", cat: "Informations", noName: true, noIcon: true, f: [["weather_entity", "Météo", "entity", ["weather"]]] },
  battery: { n: "Batteries", i: "battery-70", cat: "Informations", name: "Titre (facultatif)", noIcon: true, f: [["entities", "Capteurs de batterie", "entities", ["sensor"]]] },
  camera: { n: "Caméra", i: "cctv", cat: "Informations", d: ["camera", "image"], noIcon: true },
  lightall: { n: "Toutes les lumières", i: "lightbulb-group", cat: "Lumières", add: { name: "Tout" }, f: [F.swap, ["entities", "Lumières commandées", "entities", ["light"]]] },
  light: { n: "Lumière", i: "lightbulb", cat: "Lumières", d: ["light"], f: [F.swap, ["slider", "Curseur de luminosité", "bool", true], ["gradient", "Bandeau à dégradé (couleurs par segment dans « Plus d'infos »)", "bool", false], ...F.gradient((w) => w.gradient), ...F.members] },
  strip: {
    n: "Bande LED à dégradé", i: "led-strip-variant", cat: "Lumières", d: ["light"], add: { points: 5, device_type: "hue" },
    f: [F.swap, ["slider", "Curseur de luminosité", "bool", true], ...F.gradient(), ...F.members],
  },
  scene: { n: "Scène", i: "palette", cat: "Lumières", d: ["scene", "script"], add: { color: "#4f7a6a", color2: "#d9d3b0", span: 6 }, f: [["color", "Couleur de gauche", "color"], ["color2", "Couleur de droite", "color"]] },
  allscenes: { n: "Toutes les scènes", i: "dots-horizontal", cat: "Lumières", add: { name: "Toutes les scènes", span: 6 }, f: [["entities", "Scènes proposées", "entities", ["scene", "script"]]] },
  toggle: { n: "Bouton", i: "gesture-tap-button", cat: "Appareils", d: TOGGLES, name: "Texte principal", add: { span: 6 }, f: [["swap", "Inverser texte principal et secondaire", "bool", false, (w) => w.style !== "tile"], ["secondary", "Texte secondaire", "template"], ["secondary_color", "Couleur du texte secondaire", "color"], ["style", "Apparence", "select", [["row", "Ligne"], ["tile", "Tuile"]]], F.color] },
  cover: { n: "Volet", i: "window-shutter", cat: "Appareils", d: ["cover"], add: { buttons: true, projection: 30 }, f: [F.swap, ["buttons", "Afficher des boutons", "bool", true], ["button_open", "Bouton Ouvrir", "bool", true, (w) => w.buttons !== false],
    ["button_stop", "Bouton Stop", "bool", true, (w) => w.buttons !== false], ["button_close", "Bouton Fermer", "bool", true, (w) => w.buttons !== false], ["projection", "Position « Projection » (0 : pas de bouton)", "int", [0, 100]], F.buttons, F.color] },
  climate: { n: "Radiateur", i: "radiator", cat: "Appareils", d: ["climate"], f: [F.swap, F.buttons, F.color] },
  fan: { n: "Ventilateur", i: "fan", cat: "Appareils", d: ["fan"], add: { extra: true }, f: [F.swap, ["extra", "Mode et sens de rotation", "bool", false], ["angle_entity", "Angle d'oscillation", "entity", ["input_select", "select", "number"]], F.buttons] },
  plug: { n: "Prise", i: "power-plug", cat: "Appareils", d: ["switch", "input_boolean"], add: { graph: true }, f: [F.swap, ["power_entity", "Capteur de puissance", "entity", ["sensor"]], ...F.graph, F.color] },
  vacuum: {
    n: "Aspirateur", i: "robot-vacuum", cat: "Appareils", d: ["vacuum"],
    f: [["map_entity", "Plan (caméra ou image)", "entity", ["camera", "image"]], ["floor_entity", "Choix de l'étage", "entity", ["select", "input_select"]],
      ["rooms", "Pièces à cocher (interrupteurs)", "entities", ["input_boolean", "switch"]], ["start_entity", "Script de lancement (facultatif)", "entity", ["script", "button", "input_button"]], F.buttons],
  },
  media: { n: "Lecteur média", i: "speaker", cat: "Média", d: ["media_player"], add: { art: true }, f: [["art", "Pochette", "bool", true], F.buttons] },
  remote: { n: "Télécommande", i: "remote-tv", cat: "Média", d: ["remote"], noIcon: true, f: [F.buttons] },
  app: { n: "Application", i: "apps", cat: "Média", d: ["remote", "media_player"], name: "Nom", add: { name: "Application", icon: "apps", span: 3 }, f: [["activity", "Application (ex. com.netflix.ninja)", "text"]] },
  source: { n: "Source", i: "video-input-hdmi", cat: "Média", d: ["media_player", "select", "input_select"], name: "Nom affiché", add: { span: 4 }, f: [["source", "Source à sélectionner", "source"]] },
};

// apparence propre à un widget : remplace le thème du dashboard
export const APPEARANCE = [["card_color", "Couleur de fond", "color"], ["card_opacity", "Opacité du fond (%)", "range", [0, 100, 45]],
  ["text_color", "Couleur du texte", "color"], ["radius", "Arrondi", "range", [0, 40, 20]], ["border_color", "Bordure", "color"],
  ["margin_top", "Marge au-dessus", "range", [0, 80, 0]], ["margin_bottom", "Marge en dessous", "range", [0, 80, 0]]];

// widgets dont les textes acceptent un modèle Jinja ({{ … }}), calculé par Home Assistant
export const TEMPLATE_TYPES = ["toggle", "pill", "notif", "title"];

// couleurs par élément : [clé, libellé, widgets concernés]
const SLIDERS = ["light", "strip", "cover", "fan", "media"];
const BUTTONS = ["light", "strip", "cover", "climate", "fan", "vacuum", "media", "remote"];
const BUBBLES = ["light", "strip", "lightall", "sensor", "toggle", "cover", "climate", "fan", "plug", "room", "notif", "scene", "allscenes"];
export const ELEMENTS = [
  ["slider_color", "Curseur : remplissage", SLIDERS],
  ["track_color", "Curseur : fond", [...SLIDERS, "battery"]],
  ["button_color", "Boutons : fond", BUTTONS],
  ["button_text_color", "Boutons : texte et icônes", BUTTONS],
  ["active_color", "Bouton actif (projection, oscillation, étage…)", ["cover", "fan", "vacuum", "media"]],
  ["icon_color", "Icône quand l'appareil est actif", BUBBLES],
  ["icon_bg", "Fond de l'icône", BUBBLES],
];
// réglages d'un type de widget qui vont dans l'onglet Style
export const STYLE_KEYS = ["color", "color2", "button_size", "shade", "height", "text_size", "text_color", "text_bg", "text_bg_opacity",
  "text_align", "text_valign", "text_shadow", "secondary_color", "graph_color", "graph_opacity", "graph_style", "members_bg", "gap"];

export const CATEGORIES = [...new Set(Object.values(TYPES).map((t) => t.cat))];

export const GESTURES = [["tap", "Appui"], ["double_tap", "Double appui"], ["hold", "Appui long"]];
export const ACTIONS = [["toggle", "Basculer"], ["more-info", "Plus d'infos"], ["navigate", "Aller à une page"], ["popup", "Ouvrir un popup"], ["perform-action", "Exécuter une action"], ["none", "Rien"]];

/** Ce que fait un geste quand aucune action n'est choisie. */
export function defaultAction(type, gesture) {
  if (gesture === "double_tap") return "Rien";
  const toggles = ["light", "strip", "lightall", "toggle", "plug", "fan"];
  const info = ["sensor", "camera", "cover", "climate", "media", "vacuum", "pill"];
  if (gesture === "tap") {
    if (toggles.includes(type)) return "Basculer";
    if (info.includes(type)) return "Plus d'infos";
    return { scene: "Lancer la scène", allscenes: "Ouvrir la liste", app: "Lancer l'application", source: "Choisir la source", room: "Aller à la page choisie", shortcut: "Aller à la page choisie" }[type] || "Rien";
  }
  if (["light", "strip", "lightall"].includes(type)) return "Réglage de la lumière";
  return [...toggles, ...info, "scene"].includes(type) ? "Plus d'infos" : "Rien";
}

// dégradé à deux côtés : une couleur de base et un halo de chaque bord
export const HALO = {
  halo_base: "#22064f", halo_left: "#46607c", halo_right: "#8f3449",
  halo_left_size: 90, halo_left_power: 100, halo_left_y: 55,
  halo_right_size: 80, halo_right_power: 100, halo_right_y: 35,
};

/** Réglages de départ tirés d'un fond existant. */
export function haloFrom(name) {
  const [, base, spots] = BACKGROUNDS[name] || BACKGROUNDS.aubergine;
  const values = { ...HALO, halo_base: base };
  for (const [side, spot] of [["left", spots.find((s) => s[0] < 0.5)], ["right", spots.find((s) => s[0] >= 0.5)]]) {
    if (!spot) values[`halo_${side}_power`] = 0;
    else Object.assign(values, { [`halo_${side}`]: spot[3], [`halo_${side}_size`]: Math.round(spot[2] * 100), [`halo_${side}_y`]: Math.round(spot[1] * 100), [`halo_${side}_power`]: 100 });
  }
  return values;
}

export const BACKGROUNDS = {
  aubergine: ["Aubergine", "#3a1c55", [[0, 0.55, 0.9, "#46607c"], [1, 0.35, 0.8, "#8f3449"], [0, 0, 1, "#22064f"]]],
  ocean: ["Océan", "#0b2038", [[1, 0, 0.9, "#1d7a74"], [0, 1, 0.9, "#3b3f8f"]]],
  braise: ["Braise", "#22101c", [[1, 1, 0.8, "#a8481f"], [0, 0, 0.8, "#5a1638"]]],
  foret: ["Forêt", "#0e1f18", [[0.9, 0.1, 0.8, "#2f6b45"], [0, 1, 0.9, "#1f4f5c"]]],
  noir: ["Noir", "#08080a", []],
};

// onglet Style : un élément à la fois
export const PARTS = [["card", "Carte"], ["icon", "Icône"], ["text", "Texte"], ["slider", "Curseur"], ["buttons", "Boutons"]];
export function partOf(key) {
  if (["icon_color", "icon_bg", "color"].includes(key)) return "icon";
  if (key.startsWith("text_") || key === "secondary_color") return "text";
  if (["slider_color", "track_color"].includes(key)) return "slider";
  if (["button_color", "button_text_color", "active_color", "button_size"].includes(key)) return "buttons";
  return "card";
}

/* ---------- apparence selon un état ---------- */
export const RULE_OPS = [["eq", "est"], ["ne", "n'est pas"], ["lt", "est inférieur à"], ["gt", "est supérieur à"]];
// changements possibles : [clé, libellé, genre, valeur de départ, widgets concernés (absent : tous)]
export const RULE_CHANGES = [
  ["icon", "Icône", "icon", "alert"],
  ["icon_color", "Couleur de l'icône", "color", "#f44336"],
  ["icon_bg", "Fond de l'icône", "color", "#5a1d1d"],
  ["anim", "Animation de l'icône", "anim", "pulse"],
  ["card_color", "Fond de la carte", "color", "#f44336"],
  ["border_color", "Bordure", "color", "#f44336"],
  ["text_color", "Couleur du texte", "color", "#ffc107"],
  ["secondary", "Texte secondaire", "text", ""],
  ["hide_graph", "Cacher la courbe", "hide", true, ["sensor", "plug"]],
  ["hide_slider", "Cacher le curseur", "hide", true, ["light", "strip"]],
  ["hide_buttons", "Cacher les boutons", "hide", true, ["cover"]],
  ["slider_color", "Curseur : remplissage", "color", "#f44336", SLIDERS],
  ["track_color", "Curseur : fond", "color", "#5a1d1d", SLIDERS],
  ["button_color", "Boutons : fond", "color", "#f44336", BUTTONS],
  ["button_text_color", "Boutons : texte", "color", "#ffffff", BUTTONS],
];

export function ruleMatches(rule, state) {
  const value = String(rule.value ?? "").trim().toLowerCase();
  const current = String(state).toLowerCase();
  if (rule.op === "lt" || rule.op === "gt") {
    const a = Number(current), b = Number(value.replace(",", "."));
    if (!value || current === "" || isNaN(a) || isNaN(b)) return false;
    return rule.op === "lt" ? a < b : a > b;
  }
  return (current === value) !== (rule.op === "ne");
}

/** Position de la première règle vraie, ou -1. L'application Android suit la même logique. */
export function activeRule(w, states) {
  return (w.rules || []).findIndex((rule) => {
    const entity = rule.entity || w.entity;
    return Boolean(entity) && ruleMatches(rule, states[entity]?.state ?? "unavailable");
  });
}

/** Le widget tel qu'il s'affiche quand la règle `index` est vraie. */
export function ruled(w, index) {
  const rule = w.rules?.[index];
  if (!rule) return w;
  const out = { ...w };
  for (const [key] of RULE_CHANGES) if (rule[key] !== undefined && rule[key] !== "") out[key] = rule[key];
  if (rule.hide_graph) out.graph = false;
  if (rule.hide_slider) out.slider = false;
  if (rule.hide_buttons) out.buttons = false;
  if (rule.icon_color || rule.icon_bg) out.icon_always = true;
  if (rule.icon_color && ["pill", "sensor", "shortcut"].includes(w.type)) out.color = rule.icon_color;
  if (rule.card_color) out.card_opacity = w.card_opacity ?? 80;
  if (rule.secondary) {
    if (w.type === "toggle") out.secondary = rule.secondary;
    else if (w.type === "pill") out.name = rule.secondary;
    else if (w.type === "notif") out.text = rule.secondary;
    else out.state_text = rule.secondary;
  }
  return out;
}
