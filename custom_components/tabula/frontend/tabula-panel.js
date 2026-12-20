// Panneau Tabula : tablettes, profils et dashboards.
const TYPES = {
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
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const uid = (p) => p + Math.random().toString(36).slice(2, 9);
const clone = (o) => JSON.parse(JSON.stringify(o));
const icon = (n) => `<ha-icon icon="mdi:${esc(n)}"></ha-icon>`;
const option = (value, label, current) => `<option value="${esc(value)}" ${value == current ? "selected" : ""}>${esc(label)}</option>`;
const select = (label, key, current, list) =>
  `<label><span>${label}</span><select data-k="${key}">${list.map(([v, l]) => option(v, l, current)).join("")}</select></label>`;
const input = (label, key, value, extra = "") =>
  `<label><span>${label}</span><input data-k="${key}" value="${esc(value)}" ${extra}></label>`;

class TabulaPanel extends HTMLElement {
  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    if (first) this.start();
  }

  set narrow(value) {
    this._narrow = value;
    const button = this.shadowRoot?.querySelector("ha-menu-button");
    if (button) button.narrow = value;
  }

  connectedCallback() {
    this._timer = setInterval(() => this.refreshDevices(), 5000);
  }

  disconnectedCallback() {
    clearInterval(this._timer);
  }

  async start() {
    this.attachShadow({ mode: "open" });
    this.tab = "devices";
    this.sel = null;
    this.shadowRoot.addEventListener("click", (e) => this.onClick(e));
    this.shadowRoot.addEventListener("change", (e) => this.onChange(e));
    await this.load();
  }

  call(type, data = {}) {
    return this._hass.callWS({ type: `tabula/${type}`, ...data });
  }

  async attempt(promise) {
    try {
      this.error = "";
      return await promise;
    } catch (err) {
      this.error = err.message || String(err);
      this.render();
      throw err;
    }
  }

  async load() {
    this.info = await this.attempt(this.call("get"));
    const current = this.profile?.id;
    this.profile = clone(this.info.profiles.find((p) => p.id === current) || this.info.profiles[0]);
    this.pageIndex = Math.min(this.pageIndex || 0, this.profile.pages.length - 1);
    this.dirty = false;
    this.render();
  }

  async refreshDevices() {
    if (!this.info || this.tab !== "devices") return;
    if (this.shadowRoot.activeElement?.matches("input,select,textarea")) return;
    const info = await this.call("get").catch(() => null);
    if (!info) return;
    // une tablette de plus : l'appairage est terminé
    if (info.devices.length > this.info.devices.length) this.code = null;
    this.info = info;
    this.render();
  }

  get page() {
    return this.profile.pages[this.pageIndex];
  }

  find(id) {
    for (const [c, list] of this.page.cols.entries()) {
      for (const [i, w] of list.entries()) {
        if (w.id === id) return { w, list, i, c };
        const j = (w.items || []).findIndex((x) => x.id === id);
        if (j >= 0) return { w: w.items[j], list: w.items, i: j, c, group: w };
      }
    }
    return null;
  }

  /* ---------- rendu ---------- */
  render() {
    if (!this.info) {
      this.shadowRoot.innerHTML = `<p style="padding:20px">${esc(this.error || "Chargement…")}</p>`;
      return;
    }
    const tabs = [["devices", "Tablettes"], ["dash", "Dashboards"], ["settings", "Réglages"]];
    const body = { devices: () => this.devicesView(), dash: () => this.dashView(), settings: () => this.settingsView() }[this.tab]();
    this.shadowRoot.innerHTML = `<style>${STYLE}</style>
      <header><ha-menu-button></ha-menu-button><h1>Tabula</h1>
        <nav>${tabs.map(([k, l]) => `<button data-tab="${k}" class="${this.tab === k ? "on" : ""}">${l}</button>`).join("")}</nav>
      </header>
      ${this.error ? `<div class="error">${esc(this.error)}</div>` : ""}
      <main>${body}</main>`;
    const menu = this.shadowRoot.querySelector("ha-menu-button");
    menu.hass = this._hass;
    menu.narrow = this._narrow;
  }

  devicesView() {
    const profiles = this.info.profiles.map((p) => [p.id, p.name]);
    const print = this.info.fingerprint;
    return `<section class="card">
      <h2>Ajouter une tablette</h2>
      <p>Dans l'application Tabula, saisis l'adresse de Home Assistant (<b>${esc(location.origin)}</b>) puis le code.</p>
      ${this.code ? `<div class="code">${this.code.slice(0, 4)} ${this.code.slice(4)}</div><p class="muted">Valable 5 minutes, une seule fois.</p>` : ""}
      <button class="primary" data-act="pair">${this.code ? "Nouveau code" : "Générer un code"}</button>
      <p class="muted">Empreinte du certificat à comparer avec celle affichée par la tablette :<br>
      <code>${print ? print.slice(0, 32).match(/.{4}/g).join(" ") : "indisponible (HA ne sert pas lui-même le HTTPS)"}</code></p>
    </section>
    <section class="card">
      <h2>Tablettes appairées</h2>
      ${this.info.devices.length ? "" : '<p class="muted">Aucune pour le moment.</p>'}
      ${this.info.devices.map((d) => `<div class="device" data-device="${d.id}">
        <span class="dot ${d.connected ? "ok" : ""}" title="${d.connected ? "Connectée" : "Hors ligne"}"></span>
        <input data-dev="name" value="${esc(d.name)}" aria-label="Nom">
        <span class="muted">${esc(d.model)}${d.battery != null ? ` · ${d.battery} %` : ""}</span>
        <select data-dev="profile" aria-label="Profil">${profiles.map(([v, l]) => option(v, l, d.profile)).join("")}</select>
        <button data-act="revoke">${this.armed === d.id ? "Confirmer ?" : "Révoquer"}</button>
      </div>`).join("")}
    </section>`;
  }

  settingsView() {
    return `<section class="card">
      <h2>Code PIN des actions sensibles</h2>
      <p class="muted">${this.info.pin_set ? "Un code est défini." : "Aucun code défini : les widgets « avec PIN » sont bloqués."}</p>
      <input id="pin" type="password" inputmode="numeric" autocomplete="new-password" placeholder="4 à 8 chiffres">
      <button class="primary" data-act="pin">Enregistrer</button>
      <button data-act="pin-clear">Supprimer le code</button>
    </section>
    <section class="card">
      <h2>Certificat de ton autorité (facultatif)</h2>
      <p class="muted">Colle ici le certificat <b>public</b> de ta CA, au format PEM. Les tablettes appairées ensuite l'épingleront : tu pourras renouveler le certificat de HA sans les réappairer. Ne colle jamais de clé privée.</p>
      <textarea id="ca" rows="10" spellcheck="false" placeholder="-----BEGIN CERTIFICATE-----">${esc(this.info.ca)}</textarea>
      <button class="primary" data-act="ca">Enregistrer</button>
    </section>`;
  }

  dashView() {
    const p = this.profile, g = this.page, style = p.style || {};
    const found = this.sel && this.find(this.sel);
    return `<section class="card bar">
        <label><span>Profil</span><select data-nav="profile">${this.info.profiles.map((x) => option(x.id, x.name, p.id)).join("")}</select></label>
        ${input("Nom", "profile.name", p.name)}
        ${input("Accent", "style.accent", style.accent || "#2196f3", 'type="color"')}
        ${input("Opacité cartes", "style.card", style.card ?? 45, 'type="range" min="0" max="100"')}
        ${input("Arrondi", "style.radius", style.radius ?? 20, 'type="range" min="0" max="40"')}
        <span class="grow"></span>
        <button data-act="dup-profile">Dupliquer</button>
        <button data-act="del-profile">${this.armed === "profile" ? "Confirmer ?" : "Supprimer"}</button>
      </section>
      <section class="card bar">
        ${p.pages.map((x, i) => `<button data-page="${i}" class="${i === this.pageIndex ? "on" : ""}">${icon(x.icon || "file")} ${esc(x.name)}</button>`).join("")}
        <button data-act="add-page">+ Page</button>
        <span class="grow"></span>
        <button data-act="cancel" ${this.dirty ? "" : "disabled"}>Annuler</button>
        <button class="primary" data-act="save" ${this.dirty ? "" : "disabled"}>Enregistrer et envoyer</button>
      </section>
      <section class="card bar">
        ${input("Nom de la page", "page.name", g.name)}
        ${input("Icône (mdi)", "page.icon", g.icon || "")}
        ${select("Colonnes", "page.ncols", g.cols.length, [1, 2, 3, 4, 5, 6].map((n) => [n, n]))}
        ${input("Largeur max (0 = libre)", "page.maxWidth", g.maxWidth ?? 600, 'type="number" min="0" max="2000" step="20"')}
        ${select("Alignement", "page.align", g.align || "center", [["start", "À gauche"], ["center", "Centré"], ["spread", "Réparti"]])}
        ${select("Barre de navigation", "page.nav", g.nav ? 1 : 0, [[1, "Visible"], [0, "Masquée"]])}
        ${p.pages.length > 1 ? `<button data-act="del-page">${this.armed === "page" ? "Confirmer ?" : "Supprimer la page"}</button>` : ""}
      </section>
      <div class="editor">
        <div class="columns">${g.cols.map((col, c) => `<div class="column">
          ${col.map((w) => this.widgetView(w)).join("")}
          <select data-add="${c}" aria-label="Ajouter un widget"><option value="">+ Ajouter…</option>${Object.entries(TYPES).map(([k, t]) => option(k, t[0])).join("")}</select>
        </div>`).join("")}</div>
        <aside class="card">${found ? this.inspector(found) : '<p class="muted">Choisis un widget pour le régler.</p>'}</aside>
      </div>`;
  }

  widgetView(w) {
    const [label, mdi] = TYPES[w.type];
    const state = w.entity && this._hass.states[w.entity];
    const name = w.name || state?.attributes.friendly_name || w.entity || label;
    const kids = w.type === "group"
      ? `<div class="kids">${(w.items || []).map((x) => this.widgetView(x)).join("")}
          <select data-add-group="${w.id}" aria-label="Ajouter dans le groupe"><option value="">+ Dans le groupe…</option>${Object.entries(TYPES).filter(([k]) => k !== "group").map(([k, t]) => option(k, t[0])).join("")}</select></div>`
      : "";
    const missing = TYPES[w.type][2].length && !w.entity;
    return `<div class="widget ${this.sel === w.id ? "cur" : ""}">
      <button data-widget="${w.id}">${icon(w.icon || mdi)}<span>${esc(name)}<small class="${missing ? "warn" : ""}">${missing ? "Entité à choisir" : label}</small></span>${w.perm === "pin" ? icon("lock") : ""}</button>
      ${kids}
    </div>`;
  }

  inspector({ w, group }) {
    const [label, , domains] = TYPES[w.type];
    let html = `<h2>${label}</h2>`;
    if (domains.length) {
      const entities = Object.keys(this._hass.states).filter((e) => domains.includes(e.split(".")[0])).sort();
      html += `<label><span>Entité</span><input data-k="w.entity" list="entities" value="${esc(w.entity || "")}" placeholder="Rechercher…">
        <datalist id="entities">${entities.map((e) => `<option value="${esc(e)}">${esc(this._hass.states[e].attributes.friendly_name || e)}</option>`).join("")}</datalist></label>`;
    }
    html += input(w.type === "title" || w.type === "group" ? "Titre" : "Nom affiché", "w.name", w.name || "");
    if (w.type !== "group") html += input("Icône (mdi)", "w.icon", w.icon || "", 'placeholder="lightbulb"');
    html += select("Largeur", "w.span", w.span || 12, [[12, "Pleine"], [6, "Moitié"], [4, "Tiers"]]);
    if (domains.length && w.type !== "sensor")
      html += select("Droit", "w.perm", w.perm || "cmd", [["read", "Lecture seule"], ["cmd", "Commande"], ["pin", "Commande avec code PIN"]]);
    html += `<div class="moves">
      <button data-act="up" title="Monter">${icon("arrow-up")}</button><button data-act="down" title="Descendre">${icon("arrow-down")}</button>
      ${group ? "" : `<button data-act="left" title="Colonne de gauche">${icon("arrow-left")}</button><button data-act="right" title="Colonne de droite">${icon("arrow-right")}</button>`}
      <button data-act="del">Retirer</button></div>`;
    return html;
  }

  /* ---------- actions ---------- */
  changed() {
    this.dirty = true;
    this.render();
  }

  newWidget(type) {
    const w = { id: uid("w"), type, span: 12 };
    if (type === "group") w.items = [];
    if (type === "title") w.name = "Titre";
    return w;
  }

  async onClick(event) {
    const el = event.composedPath().find((n) => n instanceof HTMLButtonElement);
    if (!el || el.disabled) return;
    const { tab, page, widget, act } = el.dataset;
    if (tab) {
      this.tab = tab;
      this.armed = null;
      return tab === "dash" && this.dirty ? this.render() : this.load();
    }
    if (page) { this.pageIndex = Number(page); this.sel = null; return this.render(); }
    if (widget) { this.sel = widget; return this.render(); }
    if (!act) return;
    const device = el.closest("[data-device]")?.dataset.device;
    const confirmKey = { revoke: device, "del-profile": "profile", "del-page": "page" }[act];
    if (confirmKey && this.armed !== confirmKey) { this.armed = confirmKey; return this.render(); }
    this.armed = null;
    const found = this.sel && this.find(this.sel);
    const swap = (d) => {
      const j = found.i + d;
      if (found.list[j]) { [found.list[found.i], found.list[j]] = [found.list[j], found.list[found.i]]; this.changed(); }
    };
    const shift = (d) => {
      const target = this.page.cols[found.c + d];
      if (target) { target.push(...found.list.splice(found.i, 1)); this.changed(); }
    };
    switch (act) {
      case "pair": this.code = (await this.attempt(this.call("pair_start"))).code; return this.render();
      case "revoke": await this.attempt(this.call("device_remove", { device_id: device })); return this.load();
      case "pin": {
        const pin = this.shadowRoot.getElementById("pin").value;
        if (!/^\d{4,8}$/.test(pin)) { this.error = "Le code doit faire 4 à 8 chiffres."; return this.render(); }
        await this.attempt(this.call("settings_save", { pin })); return this.load();
      }
      case "pin-clear": await this.attempt(this.call("settings_save", { pin: "" })); return this.load();
      case "ca": await this.attempt(this.call("settings_save", { ca: this.shadowRoot.getElementById("ca").value })); return this.load();
      case "save": await this.attempt(this.call("profile_save", { profile: this.profile })); return this.load();
      case "cancel": this.sel = null; return this.load();
      case "dup-profile": {
        const copy = { ...clone(this.profile), id: uid("p"), name: `${this.profile.name} (copie)` };
        await this.attempt(this.call("profile_save", { profile: copy }));
        this.profile = copy; return this.load();
      }
      case "del-profile": await this.attempt(this.call("profile_delete", { profile_id: this.profile.id })); this.profile = null; return this.load();
      case "add-page":
        this.profile.pages.push({ id: uid("pg"), name: "Nouvelle page", icon: "star", nav: true, maxWidth: 600, align: "center", cols: [[], []] });
        this.pageIndex = this.profile.pages.length - 1; this.sel = null; return this.changed();
      case "del-page": this.profile.pages.splice(this.pageIndex, 1); this.pageIndex = 0; this.sel = null; return this.changed();
      case "up": return swap(-1);
      case "down": return swap(1);
      case "left": return shift(-1);
      case "right": return shift(1);
      case "del": found.list.splice(found.i, 1); this.sel = null; return this.changed();
    }
  }

  async onChange(event) {
    const el = event.composedPath()[0];
    const { dev, nav, add, addGroup, k } = el.dataset;
    const value = el.value;
    if (dev) {
      const device_id = el.closest("[data-device]").dataset.device;
      await this.attempt(this.call("device_update", { device_id, [dev]: value }));
      el.blur();
      return this.load();
    }
    if (nav === "profile") {
      this.profile = clone(this.info.profiles.find((p) => p.id === value));
      this.pageIndex = 0; this.sel = null; this.dirty = false;
      return this.render();
    }
    if (add !== undefined && value) {
      const w = this.newWidget(value);
      this.page.cols[Number(add)].push(w); this.sel = w.id; return this.changed();
    }
    if (addGroup && value) {
      const w = this.newWidget(value);
      this.find(addGroup).w.items.push(w); this.sel = w.id; return this.changed();
    }
    if (!k) return;
    const [scope, key] = k.split(".");
    if (k === "page.ncols") {
      const cols = this.page.cols, n = Number(value);
      while (cols.length < n) cols.push([]);
      while (cols.length > n) { const last = cols.pop(); cols[cols.length - 1].push(...last); }
      return this.changed();
    }
    const target = { profile: this.profile, style: (this.profile.style ||= {}), page: this.page, w: this.sel && this.find(this.sel).w }[scope];
    const numeric = ["card", "radius", "maxWidth", "span"].includes(key);
    target[key] = key === "nav" ? value === "1" : numeric ? Math.round(Number(value)) : value.trim();
    if (key === "icon") target[key] = target[key].replace(/^mdi:/, "");
    if (scope === "w" && key === "entity" && !value) delete target.entity;
    this.changed();
  }
}

const STYLE = `
:host{display:block;min-height:100vh;background:var(--primary-background-color);color:var(--primary-text-color);font:14px/1.4 var(--paper-font-body1_-_font-family,Roboto,sans-serif)}
header{display:flex;flex-wrap:wrap;align-items:center;gap:12px;padding:8px 16px;background:var(--card-background-color);border-bottom:1px solid var(--divider-color)}
h1{font-size:20px;margin:0;font-weight:500}h2{font-size:16px;margin:0 0 8px}
nav{display:flex;gap:4px}
main{padding:16px;display:flex;flex-direction:column;gap:12px;max-width:1300px;margin:0 auto}
.card{background:var(--card-background-color);border:1px solid var(--divider-color);border-radius:12px;padding:14px}
button,input,select,textarea{font:inherit;color:var(--primary-text-color);background:var(--card-background-color);border:1px solid var(--divider-color);border-radius:8px;padding:7px 10px}
button{cursor:pointer}button:disabled{opacity:.4;cursor:default}
button.on,button.primary{background:var(--primary-color);border-color:var(--primary-color);color:var(--text-primary-color,#fff)}
input[type=color]{padding:2px;width:48px;height:36px}input[type=range]{padding:0}
textarea{display:block;width:100%;box-sizing:border-box;margin-bottom:8px;font-family:monospace;font-size:12px}
.bar{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end}
.grow{flex:1}
label{display:flex;flex-direction:column;gap:3px}label>span{font-size:12px;color:var(--secondary-text-color)}
.muted{color:var(--secondary-text-color)}
.error{margin:12px 16px 0;padding:10px 14px;border-radius:8px;border:1px solid var(--error-color);color:var(--error-color)}
.code{font-size:40px;font-weight:600;letter-spacing:4px;font-variant-numeric:tabular-nums;margin:8px 0}
code{word-break:break-all}
.device{display:flex;flex-wrap:wrap;gap:10px;align-items:center;padding:8px 0;border-top:1px solid var(--divider-color)}
.dot{width:10px;height:10px;border-radius:50%;background:var(--disabled-text-color,#999)}.dot.ok{background:var(--success-color,#4caf50)}
.editor{display:grid;grid-template-columns:minmax(0,1fr) 280px;gap:12px;align-items:start}
.editor aside{display:flex;flex-direction:column;gap:10px;position:sticky;top:8px}
.columns{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(180px,1fr);gap:8px;overflow-x:auto}
.column{display:flex;flex-direction:column;gap:6px;border:1px dashed var(--divider-color);border-radius:12px;padding:8px}
.widget>button{display:flex;gap:10px;align-items:center;width:100%;text-align:left}
.widget>button span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis}
.widget small{display:block;color:var(--secondary-text-color)}.widget small.warn{color:var(--error-color)}
.widget.cur>button{outline:2px solid var(--primary-color)}
.kids{display:flex;flex-direction:column;gap:6px;margin:6px 0 0 14px;border-left:3px solid var(--divider-color);padding-left:8px}
.moves{display:flex;gap:6px;flex-wrap:wrap}
@media (max-width:800px){.editor{grid-template-columns:1fr}.editor aside{position:static}}
`;

customElements.define("tabula-panel", TabulaPanel);
