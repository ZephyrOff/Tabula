// Aperçu fidèle de la tablette : mêmes dimensions (1 px = 1 dp) et mêmes règles que l'application.
import { BACKGROUNDS, HALO, TEMPLATE_TYPES, TYPES, activeRule, ruled } from "./schema.js?v=0.7.0";

export const DEVICES = {
  t805: ["Galaxy Tab S 10.5 (SM-T805)", 1280, 800],
  a9: ["Galaxy Tab A9+", 1280, 800],
  s9: ["Galaxy Tab S9+", 1317, 823],
};

export const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
// « nom » : Material Design Icons ; « pack:nom » : pack ajouté à Home Assistant
export const icon = (n) => `<ha-icon icon="${String(n).includes(":") ? "" : "mdi:"}${esc(n)}"></ha-icon>`;

const rgba = (hex, a) => `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(",")},${a})`;
const num = (v) => (v === undefined || v === null || v === "" || isNaN(Number(v)) ? null : Number(v));
const fmt = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace(".", ","));
const percentOf = (b) => Math.round((b ?? 255) / 2.55);

export const MODES = { off: "Arrêt", heat: "Chauffe", cool: "Froid", auto: "Auto", heat_cool: "Chaud/froid", dry: "Sec", fan_only: "Ventilation" };
const WEATHER = {
  sunny: "weather-sunny", "clear-night": "weather-night", cloudy: "weather-cloudy", partlycloudy: "weather-partly-cloudy", rainy: "weather-rainy",
  pouring: "weather-pouring", snowy: "weather-snowy", fog: "weather-fog", lightning: "weather-lightning", windy: "weather-windy",
};
const VACUUM = { docked: "Sur sa base", cleaning: "Nettoyage", returning: "Retour à la base", paused: "En pause", idle: "Inactif", error: "Erreur" };
const CLASS_ICONS = { temperature: "thermometer", humidity: "water-percent", power: "flash", battery: "battery", energy: "lightning-bolt", door: "door", window: "window-closed", motion: "motion-sensor" };

const bubble = (name, active, color, cls = "") =>
  `<span class="bubble ${cls}" style="${active ? `color:var(--ico,${color});background:var(--icobg,${rgba(color, 0.26)})` : ""}">${icon(name)}</span>`;
const labels = (name, sub, color) => `<div class="labels"><b>${esc(name)}</b>${sub === null || sub === "" ? "" : `<small style="${color ? `color:${color};opacity:1` : ""}">${esc(sub)}</small>`}</div>`;
const slider = (value, color) =>
  `<div class="slider"><i style="width:${value}%;background:var(--slider,${color})"></i><span style="left:clamp(9px,${value}%,calc(100% - 9px))"></span></div>`;
const chip = (html, on = false, color = "#2196f3") => `<span class="chip" style="${on ? `background:var(--active,${rgba(color, 0.45)})` : ""}">${html}</span>`;
const square = (name, on = false) => `<span class="square" style="${on ? "background:var(--active,#ffffff55)" : ""}">${icon(name)}</span>`;

// courbe lissée : moyennes sur quelques tranches (l'application fait de même)
function averaged(values, count = 14) {
  if (values.length <= count) return values;
  return Array.from({ length: count }, (_, i) => {
    const part = values.slice(Math.floor((i * values.length) / count), Math.floor(((i + 1) * values.length) / count));
    return part.reduce((a, b) => a + b, 0) / part.length;
  });
}

export function sparkline(raw, color, opacity = 55, smooth = false) {
  const values = smooth && raw ? averaged(raw) : raw;
  if (!values || values.length < 2) return "";
  const low = Math.min(...values);
  const range = Math.max(...values) - low;
  const at = values.map((v, i) => [(i * 100) / (values.length - 1), 36 - (range ? (v - low) / range : 0.5) * 30]);
  // lissée : des arcs qui passent par les milieux, sans dépasser les valeurs
  const line = smooth
    ? `M${at[0]}${at.slice(1, -1).map(([x, y], i) => ` Q${x},${y} ${(x + at[i + 2][0]) / 2},${(y + at[i + 2][1]) / 2}`).join("")} L${at.at(-1)}`
    : `M${at.join(" L")}`;
  return `<svg class="spark" viewBox="0 0 100 40" preserveAspectRatio="none"><path d="${line} L100,40 L0,40 Z" fill="${color}" opacity="${(opacity * 0.26) / 100}"/><path d="${line}" fill="none" stroke="${color}" stroke-opacity="${opacity / 100}" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg>`;
}

/** Contenu d'un widget. `ctx` : hass, accent, image(id), history(entité, heures). */
function content(w, ctx) {
  const { hass, accent } = ctx;
  const st = (id) => (id ? hass.states[id] : null);
  const state = st(w.entity);
  const s = state?.state ?? "unavailable";
  const a = state?.attributes ?? {};
  const available = s !== "unavailable" && s !== "unknown";
  const on = s === "on";
  const name = w.name || a.friendly_name || w.entity || "Entité à choisir";
  const lock = w.perm === "pin" ? `<span class="lock">${icon("lock")}</span>` : "";
  const dim = available ? "" : "opacity:.45";
  const card = (inner, extra = "", cls = "") => `<div class="card ${cls}" style="${extra}">${inner}${lock}</div>`;
  const graph = (entity, color) => (w.graph ? sparkline(ctx.history(entity, w.hours || 24), w.graph_color || color, w.graph_opacity ?? 55, w.graph_style === "smooth") : "");
  const sized = `--k:${(w.button_size || 100) / 100}`;
  const picture = (entity) => st(entity)?.attributes?.entity_picture;

  switch (w.type) {
    case "title":
      return `<div class="title">${icon(w.icon || "label")}<b>${esc(w.name)}</b><hr></div>`;
    case "banner": {
      const url = ctx.image(w.image);
      const across = { left: "flex-start", right: "flex-end" }[w.text_align] || "center";
      const down = { top: "flex-start", bottom: "flex-end" }[w.text_valign] || "center";
      const text = `font-size:${w.text_size || 32}px;color:${w.text_color || "#fff"};${w.text_shadow === false ? "text-shadow:none;" : ""}${w.text_bg ? `background:${rgba(w.text_bg, (w.text_bg_opacity ?? 60) / 100)}` : ""}`;
      return card(`${url ? `<img src="${url}" alt="">` : ""}<i class="shade" style="background:rgba(0,0,0,${(w.shade || 0) / 100})"></i>${w.name ? `<h2 style="${text}">${esc(w.name)}</h2>` : ""}`,
        `height:${w.height || 148}px;justify-content:${across};align-items:${down}`, "banner");
    }
    case "room": {
      const temp = num(st(w.temp_entity)?.state);
      const lit = st(w.light_entity)?.state === "on";
      const url = ctx.image(w.image);
      const img = url ? `<img src="${url}" alt="">` : "";
      const sub = temp === null ? "" : `${fmt(temp)} °C`;
      if (w.style === "card")
        return card(`${img}${bubble("lightbulb", lit, "#ffc107")}<b>${esc(w.name || "Pièce")}</b><small>${esc(sub)}</small>`, "", `room tall ${lit ? "lit" : ""}`);
      return card(`${img}<div class="head">${bubble(w.icon || "sofa", false, accent)}${labels(w.name || "Pièce", sub || null)}</div>`, "", "room");
    }
    case "shortcut":
      return card(`<span style="color:${w.color || "#fff"}">${icon(w.icon || "home")}</span><b>${esc(w.name || "")}</b>`, "", "tile");
    case "pill": {
      const kind = w.kind || "state";
      const list = (w.entities || []).map(st).filter(Boolean);
      let glyph = "information", color = "#fff", text = w.name || "";
      if (kind === "state") {
        const value = num(s);
        glyph = CLASS_ICONS[a.device_class] || "information";
        text ||= w.entity ? `${value === null ? s : fmt(value)} ${a.unit_of_measurement || ""}`.trim() : "Entité à choisir";
      } else if (kind === "presence") {
        const home = list.filter((x) => x.state === "home" || x.state === "on");
        [glyph, color] = ["home-account", "#ffc107"];
        text ||= home.length ? home.map((x) => x.attributes.friendly_name).join(", ") : "Personne";
      } else if (kind === "power") {
        [glyph, color] = ["flash", "#ffa000"];
        text ||= `${Math.round(list.reduce((t, x) => t + (num(x.state) || 0), 0))} W`;
      } else if (kind === "open") {
        const open = list.filter((x) => x.state === "on").length;
        [glyph, color] = [open ? "door-open" : "door", open ? "#ff9800" : "#fff"];
        text ||= open ? `${open} ouvert${open > 1 ? "s" : ""}` : "Fermé";
      } else {
        const levels = list.map((x) => num(x.state)).filter((v) => v !== null);
        const low = levels.length ? Math.min(...levels) : null;
        [glyph, color] = ["battery-70", low !== null && low <= 20 ? "#ef4444" : "#4caf50"];
        text ||= low === null ? "—" : `${Math.round(low)} %`;
      }
      return `<span class="pill"><span style="color:${w.color || color}">${icon(w.icon || glyph)}</span>${esc(text)}</span>${lock}`;
    }
    case "notif": {
      const badge = st(w.badge_entity);
      const value = badge ? `${badge.state} ${badge.attributes.unit_of_measurement || ""}`.trim() : w.text || "";
      return `<div class="card notif">${bubble(w.icon || "bell", false, accent, "big")}${labels(w.name || "Notification", null)}${value ? `<span class="badge">${esc(value)}</span>` : ""}${lock}</div>`;
    }
    case "sensor": {
      const n = num(s);
      const shown = !available ? "—" : n !== null ? fmt(n) : on ? "Actif" : s === "off" ? "Inactif" : s;
      const color = w.color || accent;
      return card(`${graph(w.entity, color)}<div class="head">${bubble(w.icon || CLASS_ICONS[a.device_class] || "gauge", true, color)}${labels(`${shown} ${a.unit_of_measurement || ""}`, name)}</div>`, "", "graph");
    }
    case "clock": {
      const now = new Date();
      const weather = st(w.weather_entity);
      return card(`<div><div class="time">${now.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}</div>${esc(now.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }))}</div>${
        weather ? `<div class="weather">${icon(WEATHER[weather.state] || "weather-partly-cloudy")}<div>${esc(weather.attributes.temperature ?? "—")} °C</div></div>` : ""}`, "", "clock");
    }
    case "battery": {
      const rows = (w.entities || []).map((id) => {
        const entity = st(id);
        const level = num(entity?.state);
        const color = level === null ? "#888" : level <= 20 ? "#ef4444" : level <= 50 ? "#f59e0b" : "#22c55e";
        return `<div class="batt"><span>${esc((entity?.attributes.friendly_name || id).replace(/ ?(batterie|battery)( level)?$/i, ""))}</span><i><u style="width:${level ?? 0}%;background:${color}"></u></i><b>${level === null ? "—" : `${Math.round(level)} %`}</b></div>`;
      });
      return card(`${w.name ? `<div class="gtitle">${esc(w.name)}</div>` : ""}${rows.join("") || '<div class="empty">Choisis des capteurs de batterie</div>'}`);
    }
    case "camera": {
      const url = picture(w.entity);
      return `<div class="camera">${url ? `<img src="${esc(url)}" alt="">` : icon("cctv")}<span class="tag">${esc(name)}</span>${lock}</div>`;
    }
    case "lightall": {
      const any = (w.entities || []).some((id) => st(id)?.state === "on");
      return card(`<div class="head">${bubble(w.icon || (any ? "lightbulb-group" : "lightbulb-group-off"), any, "#ffc107")}${labels(w.name || "Tout", any ? "Allumé" : "Éteint")}</div>`);
    }
    case "light":
    case "strip": {
      const row = (id, label, kid) => {
        const entity = st(id);
        const lit = entity?.state === "on";
        const attrs = entity?.attributes ?? {};
        const color = attrs.rgb_color ? `#${attrs.rgb_color.map((v) => v.toString(16).padStart(2, "0")).join("")}` : "#ffc107";
        const bri = lit ? percentOf(attrs.brightness) : 0;
        const dimmable = (attrs.supported_color_modes || []).some((m) => m !== "onoff");
        const sub = !entity || entity.state === "unavailable" ? "Indisponible" : !lit ? "Éteint" : dimmable ? `${bri} %` : "Allumé";
        const chevron = !kid && w.expand !== false && (w.members?.length || (w.type === "light" && attrs.entity_id?.length)) ? square("chevron-down") : "";
        const member = kid ? (w.members || []).find((m) => m.entity === id) : null;
        const glyph = (kid ? member?.icon : w.icon) || (w.type === "strip" ? "led-strip-variant" : "lightbulb");
        return `<div class="head ${kid ? "kid" : ""}">${bubble(glyph, lit, member?.color || color)}${labels(label, sub)}${chevron}${dimmable && w.slider !== false ? slider(bri, color) : ""}</div>`;
      };
      // le volet des membres est montré ouvert quand le widget est sélectionné
      const drawer = w.members?.length && w.id === ctx.selected
        ? `<div class="drawer" style="background:${rgba(w.members_bg || "#ffffff", 0.12)}">${w.members.map((m) => row(m.entity, m.name || st(m.entity)?.attributes.friendly_name || m.entity, true)).join("")}</div>`
        : "";
      return card(row(w.entity, name) + drawer, dim);
    }
    case "scene":
    case "allscenes": {
      const all = w.type === "allscenes";
      return `<div class="scene" style="background:linear-gradient(100deg,${all ? "#ffffff14,#ffffff14" : `${w.color || "#4f7a6a"} 25%,${w.color2 || "#d9d3b0"}`})">${bubble(w.icon || (all ? "dots-horizontal" : "palette"), false, accent)}<b>${esc(all ? w.name || "Toutes les scènes" : name)}</b>${lock}</div>`;
    }
    case "toggle": {
      const domain = (w.entity || "").split(".")[0];
      const momentary = ["scene", "script", "button", "input_button"].includes(domain);
      const color = w.color || accent;
      const glyph = w.icon || (domain === "scene" ? "palette" : domain === "script" ? "play" : "power");
      // sans entité : un bouton libre, avec ses deux textes
      const free = !w.entity;
      const primary = free ? w.name || "" : name;
      const second = w.secondary || (free ? "" : s === "unavailable" ? "Indisponible" : momentary ? "Lancer" : on ? "Activé" : "Désactivé");
      const faded = free ? "" : dim;
      if (w.style === "tile")
        return card(`<span style="color:var(--ico,${w.color || "inherit"})">${icon(glyph)}</span><b>${esc(primary)}</b>${w.secondary ? `<small style="color:${w.secondary_color || "inherit"}">${esc(w.secondary)}</small>` : ""}`,
          `${faded};${on ? `background:${rgba(color, 0.45)}` : ""}`, "tile");
      return card(`<div class="head">${bubble(glyph, on || (free && Boolean(w.color || w.icon_color || ctx.theme.icon_color)), color)}${labels(primary, second, w.secondary_color)}</div>`, faded);
    }
    case "cover": {
      const position = num(a.current_position);
      const color = w.color || "#2196f3";
      const sub = (!available ? "Indisponible" : s === "closed" ? "Fermé" : "Ouvert") + (position === null ? "" : ` · ${Math.round(position)} %`);
      const projection = w.projection ?? 0;
      const shown = [w.button_open !== false && chip("Ouvrir"), w.button_stop !== false && chip("Stop"), projection && position !== null && chip("Projection", Math.round(position) === projection, color), w.button_close !== false && chip("Fermer")].filter(Boolean).join("");
      const buttons = w.buttons === false || !shown ? "" : `<div class="buttons">${shown}</div>`;
      return card(`<div class="head">${bubble(w.icon || "window-shutter", s !== "closed", color)}${labels(name, sub)}${position === null ? "" : slider(position, color)}</div>${buttons}`, `${dim};${sized}`, "ctl");
    }
    case "climate": {
      const current = num(a.current_temperature);
      const target = num(a.temperature);
      const sub = (MODES[s] || (available ? s : "Indisponible")) + (current === null ? "" : ` · ${current} °C`);
      const mode = { off: "power", auto: "autorenew", cool: "snowflake" }[s] || "fire";
      return card(`<div class="head">${bubble(w.icon || "thermostat", s !== "off" && available, w.color || "#4caf50")}${labels(name, sub)}<span class="step">−</span><span class="target">${target === null ? "—" : target.toFixed(1).replace(".", ",")}</span><span class="step">+</span>${square(mode)}</div>`, `${dim};${sized}`, "ctl");
    }
    case "fan": {
      const percent = on ? Math.round(num(a.percentage) ?? 100) : 0;
      const sub = !available ? "Indisponible" : on ? `${percent} %` : "Éteint";
      const angle = st(w.angle_entity)?.state;
      const extra = w.extra ? `<div class="fanrow">${chip(`${icon("leaf")} ${esc(a.preset_mode || "Mode")}`)}${square("arrow-left")}${square("arrow-right")}<span class="grow"></span>${angle ? chip(esc(angle)) : ""}</div>` : "";
      return card(`<div class="head">${bubble(w.icon || "fan", on, "#29b6f6")}${labels(name, sub)}</div><div class="fanrow">${slider(percent, "#29b6f6")}${square("arrow-oscillating", a.oscillating)}</div>${extra}`, `${dim};${sized}`, "ctl");
    }
    case "plug": {
      const power = num(st(w.power_entity)?.state);
      const color = w.color || "#4caf50";
      const sub = !available ? "Indisponible" : !on ? "Éteinte" : power === null ? "Allumée" : `${Math.round(power)} W`;
      return card(`${on ? graph(w.power_entity, color) : ""}<div class="head">${bubble(w.icon || (on ? "power-plug" : "power-plug-off"), on, color)}${labels(name, sub)}</div>`, dim, "graph");
    }
    case "vacuum": {
      const floor = st(w.floor_entity);
      const map = picture(w.map_entity);
      return card(`<div class="chips">${chip(esc(VACUUM[s] || (available ? s : "Indisponible")))}${(floor?.attributes.options || []).map((o) => chip(esc(o), o === floor.state, accent)).join("")}</div>${
        w.map_entity ? `<div class="map">${map ? `<img src="${esc(map)}" alt="">` : icon("floor-plan")}</div>` : ""}${
        w.rooms?.length ? `<div class="chips">${w.rooms.map((id) => chip(esc(st(id)?.attributes.friendly_name || id), st(id)?.state === "on", accent)).join("")}</div>` : ""}
        <div class="buttons">${chip(`${icon("play")} Nettoyer`)}${chip(`${icon("pause")} Pause`)}${chip(`${icon("home-lightning-bolt")} Base`)}</div>`, `${dim};${sized}`, "ctl");
    }
    case "media": {
      const url = a.entity_picture;
      const volume = Math.round((a.volume_level ?? 0) * 100);
      return card(`${w.art === false ? "" : `<div class="art">${url ? `<img src="${esc(url)}" alt="">` : icon("music-note")}</div>`}<div class="center"><b>${esc(a.media_title || name)}</b><small>${esc([a.media_artist, a.source].filter(Boolean).join(" · ") || (available ? s : "Indisponible"))}</small></div>
        <div class="transport">${square("skip-previous")}<span class="square big">${icon(s === "playing" ? "pause" : "play")}</span>${square("skip-next")}</div>
        <div class="fanrow">${square(a.is_volume_muted ? "volume-off" : "volume-high", a.is_volume_muted)}${slider(volume, accent)}${a.source_list?.length ? square("import") : ""}</div>`, `${dim};${sized}`, "media ctl");
    }
    case "remote": {
      const key = (cls, name_) => `<span class="${cls}">${icon(name_)}</span>`;
      return card(`<div class="dpad">${key("up", "chevron-up")}${key("left", "chevron-left")}${key("ok", "circle-medium")}${key("right", "chevron-right")}${key("down", "chevron-down")}</div>
        <div class="transport">${["keyboard-backspace", "home", "menu", "cog", "play-pause"].map((i) => square(i)).join("")}</div>`, `${dim};${sized}`, "ctl");
    }
    case "app":
      return card(`<span>${icon(w.icon || "apps")}</span><b>${esc(w.name || "Application")}</b>`, dim, "tile");
    case "source": {
      const current = a.source ?? s;
      return card(`<b>${esc(w.name || w.source || "Source")}</b>`, `${dim};${w.source && current === w.source ? `background:${rgba("#4caf50", 0.45)}` : ""}`, "tile");
    }
    default:
      return "";
  }
}

export function visible(w, hass) {
  const rule = w.visible;
  if (!rule?.entity) return true;
  return (hass.states[rule.entity]?.state === (rule.state || "on")) !== Boolean(rule.invert);
}

// couleurs par élément, transmises à la feuille de style
const VARS = { slider_color: "--slider", track_color: "--track", button_color: "--btn", button_text_color: "--btntext", active_color: "--active", icon_color: "--ico", icon_bg: "--icobg" };
const elementVars = (source) => Object.entries(VARS).filter(([key]) => source[key]).map(([key, name]) => `${name}:${source[key]}`);

function widget(source, ctx) {
  // les modèles sont remplacés par leur résultat avant le dessin
  const written = TEMPLATE_TYPES.includes(source.type) && ctx.text
    ? { ...source, name: ctx.text(source.name), secondary: ctx.text(source.secondary), text: ctx.text(source.text) }
    : source;
  // apparence selon l'état ; l'éditeur peut forcer une règle pour la montrer
  const w = ruled(written, ctx.force?.id === source.id ? ctx.force.index : activeRule(source, ctx.hass.states));
  let inner =
    w.type === "group"
      ? `<div class="${w.background === false ? "" : "card inbg"}">${w.name ? `<div class="gtitle">${esc(w.name)}</div>` : ""}<div class="flow" data-zone="${esc(w.id)}" style="--gap:${w.gap ?? (w.background === false ? 9 : 4)}px">${(w.items || []).map((x) => widget(x, ctx)).join("") || '<div class="empty">Glisse des widgets ici</div>'}</div></div>`
      : content(w, ctx);
  if (w.swap) inner = inner.replace(/(<div class="labels"><b>)([^<]*)(<\/b><small[^>]*>)([^<]*)(<\/small>)/g, "$1$4$3$2$5");
  if (w.state_text) inner = inner.replace(/(<div class="labels"><b>[^<]*<\/b>)(<small[^>]*>[^<]*<\/small>)?/, (_, head) => `${head}<small>${esc(w.state_text)}</small>`);
  const span = w.span ?? 12;
  const width = span ? `width:calc((100% + var(--gap, 9px)) * ${span / 12} - var(--gap, 9px))` : "";
  const cls = `it ${w.id === ctx.selected ? "cur" : ""} ${visible(w, ctx.hass) ? "" : "faded"} ${w.icon_always ? "ico-on" : ""} ${w.anim && w.anim !== "none" ? `anim-${w.anim}` : ""}`;
  // apparence propre au widget
  const look = [];
  const theme = ctx.theme;
  if (w.card_color || w.card_opacity !== undefined) look.push(`--card:${rgba(w.card_color || theme.card_color || "#0e0816", (w.card_opacity ?? theme.card ?? 45) / 100)}`);
  if (w.text_color && w.type !== "banner") look.push(`color:${w.text_color}`);
  if (w.radius !== undefined) look.push(`--rad:${w.radius}px`);
  if (w.border_color) look.push(`--line:1px solid ${w.border_color}`);
  look.push(...elementVars(w));
  if (w.margin_top) look.push(`margin-top:${w.margin_top}px`);
  if (w.margin_bottom) look.push(`margin-bottom:${w.margin_bottom}px`);
  const own = w.card_color || w.card_opacity !== undefined ? "own" : "";
  return `<div class="${cls} ${own}" data-id="${esc(w.id)}" style="${[width, ...look].join(";")}">${inner}</div>`;
}

export function background(style, image) {
  if (style.bg === "custom") return `linear-gradient(160deg,${style.bg_color || "#1b1030"},${style.bg_color2 || style.bg_color || "#1b1030"})`;
  if (style.bg === "halo") {
    const v = { ...HALO, ...style };
    const spot = (side, x) => `radial-gradient(circle ${v[`halo_${side}_size`]}cqw at ${x}% ${v[`halo_${side}_y`]}%,${rgba(v[`halo_${side}`], v[`halo_${side}_power`] / 100)},transparent 70%)`;
    return [spot("right", 100), spot("left", 0), v.halo_base].join(",");
  }
  if (style.bg === "image") {
    const url = image(style.image);
    if (url) return `linear-gradient(#0007,#0007),url(${url}) center/cover`;
  }
  const [, base, spots] = BACKGROUNDS[style.bg] || BACKGROUNDS.aubergine;
  return [...spots.map(([x, y, r, c]) => `radial-gradient(circle ${r * 100}cqw at ${x * 100}% ${y * 100}%,${c},transparent 70%)`).reverse(), base].join(",");
}

/** Popup dessiné par-dessus la page : mêmes règles de taille que l'application. */
function popupHTML(popup, width, ctx) {
  const count = popup.cols.length;
  const position = popup.position || "bottom";
  const size = position === "full" ? width : Math.min(width - 32, count * 380 + (count - 1) * 14 + 32);
  const style = ctx.theme;
  const fill = (style.bg === "custom" && style.bg_color) || (style.bg === "halo" && style.halo_base) || "#181224";
  return `<div class="veil ${position}" style="background:${popup.dim === false ? "transparent" : "#0009"}">
    <div class="popup" style="width:${size}px;background:${rgba(fill, 0.95)}">
      <div class="phead">${icon(popup.icon || "dock-window")}<b>${esc(popup.name)}</b><span class="x">${icon("close")}</span></div>
      <div class="pcols">${popup.cols.map((col, c) => `<div class="col"><div class="flow" data-zone="c${c}">${col.map((w) => widget(w, ctx)).join("") || '<div class="empty">Glisse des widgets ici</div>'}</div></div>`).join("")}</div>
    </div></div>`;
}

export function screenHTML(profile, pageIndex, hass, selected, [, width, height], assets, popup) {
  const page = profile.pages[pageIndex];
  const style = profile.style || {};
  const accent = style.accent || "#2196f3";
  const zoom = (style.size || 100) / 100;
  const mode = style.nav || "bottom";
  const inner = width / zoom;
  const tall = height / zoom;
  const count = page.cols.length;
  const max = page.maxWidth ?? 600;
  const left = mode === "left" ? 88 : 22;
  const free = inner - left - 22 - 22 * (count - 1);
  // largeur propre à chaque colonne, en proportion d'une colonne normale (la largeur max vaut pour celle-ci)
  const weights = page.cols.map((_, i) => page.widths?.[i] || 1);
  const total = weights.reduce((a, b) => a + b, 0);
  const unit = max > 0 ? Math.min(free / total, max) : free / total;
  const align = page.align || "center";
  const spread = align === "spread" ? (free - unit * total) / (count + 1) : 0;
  const ctx = { hass, accent, selected, theme: style, ...assets };

  const shown = profile.pages.filter((p) => p.nav !== false);
  const docked = (profile.popups || []).filter((p) => p.dock);
  let nav = "";
  if (mode === "none") {
    if (pageIndex) nav = `<span class="home" data-goto="0">${icon("home")}</span>`;
  } else {
    nav = `<nav class="${mode}">${(shown.length ? shown : [profile.pages[0]]).map((p) => `<span class="${p === page ? "on" : ""}" data-goto="${profile.pages.indexOf(p)}" title="${esc(p.name)}" style="${p === page ? `background:${rgba(accent, 0.4)}` : ""}">${icon(p.icon || "home")}</span>`).join("")}${docked.map((p) => `<span data-gopopup="${esc(p.id)}" title="${esc(p.name)}">${icon(p.icon || "dock-window")}</span>`).join("")}</nav>`;
  }

  return `<div class="screen" style="width:${width}px;height:${height}px">
    <div class="zoom" style="zoom:${zoom};width:${inner}px;height:${tall}px;--card:${rgba(style.card_color || "#0e0816", (style.card ?? 45) / 100)};--rad:${style.radius ?? 20}px;color:${style.text_color || "#fff"};--line:${style.border_color ? `1px solid ${style.border_color}` : "0 none"};${elementVars(style).join(";")}">
    <div class="back" style="background:${background(style, assets.image)}"></div>
    <div class="cols" style="padding:0 22px 0 ${left}px;justify-content:${align === "start" ? "flex-start" : "center"}">${page.cols
      .map((col, c) => `<div class="col" style="width:${unit * weights[c]}px;margin-left:${(c ? 22 : 0) + spread}px"><div class="flow" data-zone="c${c}" style="padding-top:${mode === "top" ? 92 : 20}px;padding-bottom:${mode === "bottom" ? 100 : 40}px">${col.map((w) => widget(w, ctx)).join("")}</div></div>`)
      .join("")}</div>${nav}${popup ? popupHTML(popup, inner, ctx) : ""}</div></div>`;
}

export const PREVIEW_CSS = `
.screen{position:relative;overflow:hidden;color:#fff;font:15px/1.3 Roboto,system-ui,sans-serif;user-select:none;--mdc-icon-size:22px}
.screen .zoom{position:relative;container-type:size}
.screen .back{position:absolute;inset:0}
.screen ha-icon{display:flex}
.screen .cols{position:absolute;inset:0;display:flex;box-sizing:border-box}
.screen .col{flex:none;overflow-y:auto;scrollbar-width:none;outline:1px dashed #ffffff30;outline-offset:-6px;border-radius:14px}
.screen .col>.flow{min-height:100%;box-sizing:border-box;padding-top:20px}
.screen .flow{display:flex;flex-wrap:wrap;gap:var(--gap,9px);align-content:flex-start;align-items:flex-start}
.screen .it{position:relative;min-width:0;cursor:grab;touch-action:none;border-radius:var(--rad)}
.screen .it.cur{outline:3px solid #fff;outline-offset:1px}
.screen .it.faded{opacity:.4}
.screen .insb{box-shadow:-5px 0 0 #fff,0 -5px 0 #fff}
.screen .zone-on{background:#ffffff14;border-radius:14px}
.screen .card{position:relative;overflow:hidden;border:var(--line);background:var(--card);border-radius:var(--rad);padding:8px 10px;box-sizing:border-box;width:100%;box-shadow:none}
.screen .it.ico-on .bubble,.screen .it.ico-on .pill>span,.screen .it.ico-on .title>ha-icon,.screen .it.ico-on .tile>span{color:var(--ico)!important}
.screen .it.ico-on .bubble{background:var(--icobg,#ffffff14)!important}
.screen .it.anim-pulse .bubble,.screen .it.anim-pulse .pill>span,.screen .it.anim-pulse .title>ha-icon,.screen .it.anim-pulse .tile>span{animation:tpulse .9s ease-in-out infinite alternate}
.screen .it.anim-spin .bubble>ha-icon,.screen .it.anim-spin .pill>span,.screen .it.anim-spin .title>ha-icon,.screen .it.anim-spin .tile>span{animation:tspin 2s linear infinite}
@keyframes tpulse{to{opacity:.3}}@keyframes tspin{to{transform:rotate(360deg)}}
.screen .inbg{padding:6px}.screen .inbg .card{background:none}
.screen .gtitle{font-size:14px;font-weight:700;padding:4px 4px 8px}
.screen .empty{width:100%;padding:14px;text-align:center;opacity:.6;font-size:13px}
.screen .head{position:relative;display:flex;align-items:center;min-height:46px}
.screen .kid{margin-left:14px;margin-top:4px}
.screen .bubble{flex:none;width:40px;height:40px;border-radius:50%;background:var(--icobg,#ffffff14);display:flex;align-items:center;justify-content:center}
.screen .bubble.big{width:58px;height:58px;--mdc-icon-size:32px}
.screen .labels{flex:1 1 0;min-width:0;margin-left:12px}
.screen .labels b,.screen .labels small{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.screen small{font-size:13px;opacity:.8}
.screen .it.own>.card,.screen .it.own>.pill{background:var(--card)}
.screen .drawer{margin-top:6px;border-radius:14px;padding:2px 6px}
.screen .lock{position:absolute;right:4px;top:4px;opacity:.55;--mdc-icon-size:14px}
.screen .slider{flex:1.1 1 0;position:relative;height:38px;margin-left:10px;border-radius:12px;overflow:hidden;background:var(--track,#ffffff22)}
.screen .slider i{position:absolute;left:0;top:0;bottom:0}
.screen .slider span{position:absolute;top:28%;bottom:28%;width:4px;margin-left:-2px;border-radius:2px;background:#fff}
.screen .buttons{display:flex;gap:6px;padding:8px 3px 0}
.screen .chips{display:flex;flex-wrap:wrap;gap:6px;padding:4px 0}
.screen .chip{display:inline-flex;align-items:center;justify-content:center;gap:6px;background:var(--btn,#ffffff22);color:var(--btntext,inherit);border-radius:99px;padding:10px 16px;font-size:14px;font-weight:700;--mdc-icon-size:18px}
.screen .buttons .chip{flex:1;padding:10px 4px}
.screen .target{width:64px;text-align:center;font-size:18px;font-weight:700}
.screen .square{flex:none;width:40px;height:40px;margin-left:8px;border-radius:12px;background:var(--btn,#ffffff22);color:var(--btntext,inherit);display:flex;align-items:center;justify-content:center}
.screen .square.big{width:62px;height:62px;border-radius:50%;--mdc-icon-size:32px}
.screen .title{display:flex;align-items:center;gap:12px;padding:10px 8px 4px}
.screen .title b{font-size:16px;white-space:nowrap}
.screen .title hr{flex:1;height:5px;border:0;margin:0;border-radius:4px;background:#00000066}
.screen .banner{display:flex;background:linear-gradient(120deg,#2b2140,#6b3a52)}
.screen .banner img,.screen .room img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.screen .banner .shade{position:absolute;inset:0}
.screen .banner h2{position:relative;margin:4px;padding:4px 12px;border-radius:12px;line-height:1.2;text-shadow:0 2px 12px #000}
.screen .room{min-height:66px;display:flex;align-items:center}
.screen .room .head{width:100%}
.screen .room img{left:35%;width:65%;opacity:.5;-webkit-mask-image:linear-gradient(90deg,transparent,#000 55%)}
.screen .room.tall{height:150px;flex-direction:column;justify-content:space-between;text-align:center}
.screen .room.tall img{left:0;width:100%;opacity:.3;-webkit-mask-image:none}
.screen .room.tall.lit img{opacity:.9}
.screen .room.tall b,.screen .room.tall small,.screen .room.tall .bubble{position:relative;text-shadow:0 2px 8px #000}
.screen .room.tall b{font-size:19px}
.screen .tile{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:9px;min-height:74px;padding:12px 4px;text-align:center;--mdc-icon-size:26px}
.screen .tile b{font-size:14px}
.screen .pill{display:inline-flex;align-items:center;justify-content:center;gap:8px;width:100%;box-sizing:border-box;background:var(--card);border:var(--line);border-radius:99px;padding:9px 15px;font-weight:700;font-size:13px;white-space:nowrap;--mdc-icon-size:19px}
.screen .notif{display:flex;align-items:center;border-radius:99px;padding-right:16px;background:linear-gradient(90deg,#0b2a22d9,#14523ad9 50%,#0e2a30d9)}
.screen .notif .bubble{color:var(--ico,inherit)}
.screen .badge{border:1px solid #ffffff33;background:#0006;border-radius:12px;padding:5px 9px;font-weight:700}
.screen .spark{position:absolute;left:0;right:0;bottom:0;width:100%;height:75%}
.screen .clock{display:flex;justify-content:space-between;align-items:center;padding:14px 20px}
.screen .time{font-size:46px;font-weight:300;line-height:1.15}
.screen .weather{text-align:center;--mdc-icon-size:44px;color:#ffc107}
.screen .weather div{color:#fff}
.screen .batt{display:flex;align-items:center;gap:10px;padding:5px 4px;font-size:13px}
.screen .batt span{width:130px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.screen .batt i{flex:1;height:8px;border-radius:9px;background:var(--track,#ffffff1a);overflow:hidden}
.screen .batt u{display:block;height:100%}
.screen .batt b{width:44px;text-align:right}
.screen .camera,.screen .map{position:relative;aspect-ratio:16/9;border-radius:var(--rad);overflow:hidden;background:#20262c;display:flex;align-items:center;justify-content:center;--mdc-icon-size:48px}
.screen .map{aspect-ratio:1;margin:4px 0}
.screen .camera img,.screen .map img{width:100%;height:100%;object-fit:cover}
.screen .map img{object-fit:contain}
.screen .tag{position:absolute;left:12px;bottom:10px;background:#000a;border-radius:99px;padding:3px 10px;font-size:12px}
.screen .scene{position:relative;display:flex;align-items:center;gap:10px;min-height:56px;padding:0 8px;border-radius:99px}
.screen .scene .bubble{background:var(--icobg,#0004);color:var(--ico,#64b5f6)}
.screen .scene b{font-size:13px}
.screen .fanrow{display:flex;align-items:center;padding-top:8px}
.screen .fanrow .slider{margin-left:0}
.screen .grow{flex:1}
.screen .media{padding:16px}
.screen .art{aspect-ratio:1;max-width:230px;margin:0 auto 12px;border-radius:18px;overflow:hidden;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,#5b3a8a,#c2486a);--mdc-icon-size:80px}
.screen .art img{width:100%;height:100%;object-fit:cover}
.screen .center{text-align:center}.screen .center b,.screen .center small{display:block}
.screen .transport{display:flex;justify-content:center;align-items:center;gap:6px;padding:10px 0 0}
.screen .dpad{display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:repeat(3,76px);gap:6px;max-width:250px;margin:6px auto;--mdc-icon-size:34px}
.screen .dpad span{background:var(--btn,#ffffff12);color:var(--btntext,inherit);border-radius:20px;display:flex;align-items:center;justify-content:center}
.screen .up{grid-area:1/2}.screen .left{grid-area:2/1}.screen .ok{grid-area:2/2}.screen .right{grid-area:2/3}.screen .down{grid-area:3/2}
.screen .veil{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;z-index:2}
.screen .veil.bottom{align-items:flex-end}.screen .veil.right{justify-content:flex-end;align-items:stretch}
.screen .popup{display:flex;flex-direction:column;gap:12px;box-sizing:border-box;max-height:90%;padding:16px;border-radius:28px;border:var(--line)}
.screen .veil.bottom .popup{border-radius:28px 28px 0 0}
.screen .veil.right .popup{max-height:none;border-radius:28px 0 0 28px}
.screen .veil.full .popup{height:100%;max-height:none;border-radius:0}
.screen .phead{display:flex;align-items:center;gap:12px;font-size:17px}
.screen .phead b{flex:1}
.screen .phead .x{width:40px;height:40px;border-radius:50%;background:#ffffff14;display:flex;align-items:center;justify-content:center}
.screen .pcols{display:flex;gap:14px;align-items:flex-start;min-height:0;overflow-y:auto;scrollbar-width:none}
.screen .pcols .col{flex:1 1 0;min-width:0;overflow:visible}
.screen .pcols .col>.flow{min-height:120px;padding:0}
.screen nav{position:absolute;display:flex;padding:7px;border-radius:99px;background:#140c1eee;border:1px solid #ffffff22;--mdc-icon-size:26px}
.screen nav.bottom{left:50%;transform:translateX(-50%);bottom:14px}
.screen nav.top{left:50%;transform:translateX(-50%);top:14px}
.screen nav.left{left:14px;top:50%;transform:translateY(-50%);flex-direction:column}
.screen nav span,.screen .home{width:54px;height:54px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#ffffffb0;cursor:pointer}
.screen nav span.on{color:#fff}
.screen .home{position:absolute;left:14px;bottom:14px;background:#1a1224ee;color:#fff;--mdc-icon-size:26px}
.screen .ctl .chip{padding:calc(7px * var(--k)) calc(12px * var(--k));font-size:calc(13px * var(--k));--mdc-icon-size:calc(16px * var(--k))}
.screen .ctl .buttons .chip{padding:calc(7px * var(--k)) 4px}
.screen .ctl .square,.screen .ctl .step{flex:none;width:calc(32px * var(--k));height:calc(32px * var(--k));--mdc-icon-size:calc(18px * var(--k))}
.screen .ctl .square.big{width:calc(52px * var(--k));height:calc(52px * var(--k));--mdc-icon-size:calc(28px * var(--k))}
.screen .ctl .step{margin-left:8px;border-radius:50%;background:var(--btn,#ffffff22);color:var(--btntext,inherit);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:calc(16px * var(--k))}
.screen .ctl .step + .target{width:52px;font-size:16px;margin-left:0}
.screen .ctl .dpad{grid-template-rows:repeat(3,calc(60px * var(--k)));max-width:calc(210px * var(--k));--mdc-icon-size:calc(28px * var(--k))}
`;
