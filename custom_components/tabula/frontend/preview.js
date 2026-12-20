// Aperçu fidèle de la tablette : mêmes dimensions (1 px = 1 dp) et mêmes règles que l'application.
export const TYPES = {
  title: ["Titre de section", "format-title", []],
  group: ["Carte groupe", "rectangle-outline", []],
  light: ["Lumière", "lightbulb", ["light"]],
  toggle: ["Bouton", "toggle-switch", ["switch", "input_boolean", "light", "fan", "script", "scene", "button", "input_button"]],
  cover: ["Volet", "window-shutter", ["cover"]],
  climate: ["Chauffage", "thermostat", ["climate"]],
  fan: ["Ventilateur", "fan", ["fan"]],
  sensor: ["Capteur", "thermometer", ["sensor", "binary_sensor"]],
  scene: ["Scène", "palette", ["scene", "script"]],
};

export const DEVICES = {
  t805: ["Galaxy Tab S 10.5 (SM-T805)", 1280, 800],
  a9: ["Galaxy Tab A9+", 1280, 800],
  s9: ["Galaxy Tab S9+", 1317, 823],
};

export const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export const icon = (n) => `<ha-icon icon="mdi:${esc(n)}"></ha-icon>`;

const rgba = (hex, a) => `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(",")},${a})`;
const num = (v) => (v === undefined || v === null || v === "" || isNaN(Number(v)) ? null : Number(v));
const percentOf = (b) => Math.round((b ?? 255) / 2.55);

function bubble(w, fallback, active, color) {
  const style = active ? `color:${color};background:${rgba(color, 0.26)}` : "";
  return `<span class="bubble" style="${style}">${icon(w.icon || fallback)}</span>`;
}

const labels = (name, sub) => `<div class="labels"><b>${esc(name)}</b><small>${esc(sub)}</small></div>`;
const slider = (value, color) =>
  `<div class="slider"><i style="width:${value}%;background:${color}"></i><span style="left:clamp(9px,${value}%,calc(100% - 9px))"></span></div>`;
const lock = (w) => (w.perm === "pin" ? `<span class="lock">${icon("lock")}</span>` : "");

const MODES = {
  off: "Arrêt", heat: "Chauffe", cool: "Froid", auto: "Auto", heat_cool: "Chaud/froid", dry: "Sec", fan_only: "Ventilation",
};

function content(w, hass, accent) {
  const state = w.entity ? hass.states[w.entity] : null;
  const s = state?.state ?? "unavailable";
  const a = state?.attributes ?? {};
  const available = s !== "unavailable" && s !== "unknown";
  const on = s === "on";
  const name = w.name || a.friendly_name || w.entity || "Entité à choisir";

  switch (w.type) {
    case "title":
      return `<div class="title">${icon(w.icon || "label")}<b>${esc(w.name)}</b><hr></div>`;
    case "light": {
      const color = a.rgb_color ? `#${a.rgb_color.map((v) => v.toString(16).padStart(2, "0")).join("")}` : "#ffc107";
      const bri = on ? percentOf(a.brightness) : 0;
      const dimmable = (a.supported_color_modes || []).some((m) => m !== "onoff");
      const sub = !available ? "Indisponible" : !on ? "Éteint" : dimmable ? `${bri} %` : "Allumé";
      return `<div class="card" style="${available ? "" : "opacity:.45"}"><div class="head">${bubble(w, "lightbulb", on, color)}${labels(name, sub)}${lock(w)}${dimmable ? slider(bri, color) : ""}</div></div>`;
    }
    case "toggle":
    case "scene": {
      const domain = (w.entity || "").split(".")[0];
      const momentary = ["scene", "script", "button", "input_button"].includes(domain);
      const sub = s === "unavailable" ? "Indisponible" : momentary ? "Lancer" : on ? "Activé" : "Désactivé";
      const fallback = domain === "scene" ? "palette" : domain === "script" ? "play" : "power";
      return `<div class="card" style="${s === "unavailable" ? "opacity:.45" : ""}"><div class="head">${bubble(w, fallback, on, accent)}${labels(name, sub)}${lock(w)}</div></div>`;
    }
    case "cover": {
      const position = num(a.current_position);
      const sub = (!available ? "Indisponible" : s === "closed" ? "Fermé" : "Ouvert") + (position === null ? "" : ` · ${Math.round(position)} %`);
      return `<div class="card"><div class="head">${bubble(w, "window-shutter", s !== "closed", "#2196f3")}${labels(name, sub)}${lock(w)}${position === null ? "" : slider(position, "#2196f3")}</div>
        <div class="buttons"><span class="chip">Ouvrir</span><span class="chip">Stop</span><span class="chip">Fermer</span></div></div>`;
    }
    case "climate": {
      const current = num(a.current_temperature);
      const target = num(a.temperature);
      const sub = (MODES[s] || (available ? s : "Indisponible")) + (current === null ? "" : ` · ${current} °C`);
      const mode = { off: "power", auto: "autorenew", cool: "snowflake" }[s] || "fire";
      return `<div class="card"><div class="head">${bubble(w, "thermostat", s !== "off" && available, "#4caf50")}${labels(name, sub)}${lock(w)}
        <span class="chip">−</span><span class="target">${target === null ? "—" : target.toFixed(1).replace(".", ",")}</span><span class="chip">+</span><span class="square">${icon(mode)}</span></div></div>`;
    }
    case "fan": {
      const percent = on ? Math.round(num(a.percentage) ?? 100) : 0;
      const sub = !available ? "Indisponible" : on ? `${percent} %` : "Éteint";
      return `<div class="card"><div class="head">${bubble(w, "fan", on, "#29b6f6")}${labels(name, sub)}${lock(w)}${slider(percent, "#29b6f6")}</div></div>`;
    }
    case "sensor": {
      const n = num(s);
      const shown = !available ? "—" : n !== null ? String(Number.isInteger(n) ? n : n.toFixed(1).replace(".", ",")) : on ? "Actif" : s === "off" ? "Inactif" : s;
      const byClass = { temperature: "thermometer", humidity: "water-percent", power: "flash", battery: "battery", energy: "lightning-bolt", door: "door", window: "window-closed", motion: "motion-sensor" };
      return `<div class="card"><div class="head">${bubble(w, byClass[a.device_class] || "gauge", true, accent)}${labels(`${shown} ${a.unit_of_measurement || ""}`, name)}</div></div>`;
    }
    default:
      return "";
  }
}

function widget(w, hass, accent, selected) {
  const inner =
    w.type === "group"
      ? `<div class="card">${w.name ? `<div class="gtitle">${esc(w.name)}</div>` : ""}<div class="flow" data-zone="${esc(w.id)}">${(w.items || []).map((x) => widget(x, hass, accent, selected)).join("") || '<div class="empty">Glisse des widgets ici</div>'}</div></div>`
      : content(w, hass, accent);
  const span = w.span || 12;
  return `<div class="it ${w.id === selected ? "cur" : ""}" data-id="${esc(w.id)}" style="width:calc((100% + 9px) * ${span / 12} - 9px)">${inner}</div>`;
}

export function screenHTML(profile, pageIndex, hass, selected, [, width, height]) {
  const page = profile.pages[pageIndex];
  const style = profile.style || {};
  const accent = style.accent || "#2196f3";
  const count = page.cols.length;
  const max = page.maxWidth ?? 600;
  const available = (width - 22 * (count + 1)) / count;
  const column = max > 0 ? Math.min(available, max) : available;
  const align = page.align || "center";
  const spread = align === "spread" ? (width - 22 * (count + 1) - column * count) / (count + 1) : 0;

  const shown = profile.pages.filter((p) => p.nav !== false);
  const current = shown.includes(page);
  const nav =
    shown.length < 2 && current
      ? ""
      : `<nav>${(shown.length ? shown : [profile.pages[0]]).map((p) => `<span class="${p === page ? "on" : ""}" data-goto="${profile.pages.indexOf(p)}" title="${esc(p.name)}" style="${p === page ? `background:${rgba(accent, 0.39)}` : ""}">${icon(p.icon || "home")}</span>`).join("")}</nav>`;

  return `<div class="screen" style="width:${width}px;height:${height}px;--card:rgba(14,8,22,${(style.card ?? 45) / 100});--rad:${style.radius ?? 20}px">
    <div class="cols" style="justify-content:${align === "start" ? "flex-start" : "center"}">${page.cols
      .map((col, c) => `<div class="col" style="width:${column}px;margin-left:${(c ? 22 : 0) + spread}px"><div class="flow" data-zone="c${c}">${col.map((w) => widget(w, hass, accent, selected)).join("")}</div></div>`)
      .join("")}</div>${nav}</div>`;
}

export const PREVIEW_CSS = `
.screen{position:relative;overflow:hidden;color:#fff;font:15px/1.3 Roboto,system-ui,sans-serif;user-select:none;background:linear-gradient(to bottom right,#24104f,#4a1f55,#6e2b45,#2e3a52);--mdc-icon-size:22px}
.screen ha-icon{display:flex}
.screen .cols{position:absolute;inset:0;display:flex;padding:0 22px}
.screen .col{flex:none;overflow-y:auto;scrollbar-width:none;outline:1px dashed #ffffff30;outline-offset:-6px;border-radius:14px}
.screen .col>.flow{min-height:100%;box-sizing:border-box;padding:20px 0 100px}
.screen .flow{display:flex;flex-wrap:wrap;gap:9px;align-content:flex-start;align-items:flex-start}
.screen .it{position:relative;min-width:0;cursor:grab;touch-action:none;border-radius:var(--rad)}
.screen .it.cur{outline:3px solid #fff;outline-offset:1px}
.screen .insb{box-shadow:-5px 0 0 #fff,0 -5px 0 #fff}
.screen .zone-on{background:#ffffff14;border-radius:14px}
.screen .card{border:0;background:var(--card);border-radius:var(--rad);padding:8px 10px;box-sizing:border-box;width:100%}
.screen .gtitle{font-size:14px;font-weight:700;padding:4px 4px 8px}
.screen .empty{width:100%;padding:14px;text-align:center;opacity:.6;font-size:13px}
.screen .head{display:flex;align-items:center;min-height:46px}
.screen .bubble{flex:none;width:40px;height:40px;border-radius:50%;background:#ffffff14;display:flex;align-items:center;justify-content:center}
.screen .labels{flex:1 1 0;min-width:0;margin-left:12px}
.screen .labels b,.screen .labels small{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.screen .labels small{font-size:13px;color:#ffffffcc}
.screen .lock{opacity:.55;--mdc-icon-size:14px}
.screen .slider{flex:1.1 1 0;position:relative;height:38px;margin-left:10px;border-radius:12px;overflow:hidden;background:#ffffff22}
.screen .slider i{position:absolute;left:0;top:0;bottom:0}
.screen .slider span{position:absolute;top:28%;bottom:28%;width:4px;margin-left:-2px;border-radius:2px;background:#fff}
.screen .buttons{display:flex;gap:6px;padding:8px 3px 0}
.screen .chip{background:#ffffff22;border-radius:99px;padding:11px 16px;font-size:14px;font-weight:700;text-align:center}
.screen .buttons .chip{flex:1}
.screen .target{width:64px;text-align:center;font-size:18px;font-weight:700}
.screen .square{width:40px;height:40px;margin-left:8px;border-radius:12px;background:#ffffff22;display:flex;align-items:center;justify-content:center}
.screen .title{display:flex;align-items:center;gap:12px;padding:10px 8px 4px}
.screen .title b{font-size:16px;white-space:nowrap}
.screen .title hr{flex:1;height:5px;border:0;margin:0;border-radius:4px;background:#00000066}
.screen nav{position:absolute;left:50%;transform:translateX(-50%);bottom:14px;display:flex;gap:0;padding:7px;border-radius:99px;background:#140c1eee;border:1px solid #ffffff22;--mdc-icon-size:26px}
.screen nav span{width:54px;height:54px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#ffffffb0;cursor:pointer}
.screen nav span.on{color:#fff}
`;
