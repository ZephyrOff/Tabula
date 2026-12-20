// Panneau Tabula : tablettes, profils et dashboards.
import { DEVICES, PREVIEW_CSS, esc, icon, screenHTML } from "./preview.js?v=0.7.1";
import { ACTIONS, APPEARANCE, BACKGROUNDS, CATEGORIES, ELEMENTS, GESTURES, HALO, SPANS, STYLE_KEYS, TEMPLATE_TYPES, TYPES, PARTS, partOf, RULE_OPS, RULE_CHANGES, activeRule, defaultAction, haloFrom } from "./schema.js?v=0.7.1";

const uid = (p) => p + Math.random().toString(36).slice(2, 9);
const clone = (o) => JSON.parse(JSON.stringify(o));
const ICONS = ["home", "lightbulb", "ceiling-light", "floor-lamp", "led-strip-variant", "window-shutter", "radiator", "thermostat", "fan", "power-plug", "television", "speaker", "sofa", "bed", "silverware-fork-knife", "stove", "shower", "desk", "tree", "car", "shield-home", "cctv", "door", "garage", "washing-machine", "robot-vacuum", "palette", "movie-open", "weather-night", "star"];
const WIDTHS = [[0.5, "½"], [0.75, "¾"], [1, "1×"], [1.25, "1¼"], [1.5, "1½"], [2, "2×"], [3, "3×"]];
const ACCENTS = ["#2196f3", "#00bcd4", "#4caf50", "#ffc107", "#f44336", "#9575cd", "#ec6fa9"];
const stored = (k, fallback) => { try { return localStorage.getItem(`tabula-${k}`) || fallback; } catch { return fallback; } };
const option = (value, label, current) => `<option value="${esc(value)}" ${String(value) === String(current) ? "selected" : ""}>${esc(label)}</option>`;
const field = (label, html) => `<label><span>${esc(label)}</span>${html}</label>`;
const select = (label, key, current, list) => field(label, `<select data-k="${key}">${list.map(([v, l]) => option(v, l, current)).join("")}</select>`);
const input = (label, key, value, extra = "") => field(label, `<input data-k="${key}" value="${esc(value)}" ${extra}>`);
const range = (label, key, value, min, max, step = 1) =>
  field(label, `<input type="range" data-live="${key}" min="${min}" max="${max}" step="${step}" value="${value}">`);

// mots français courants vers les noms d'icônes
const FRENCH = { lumiere: "lightbulb ceiling-light lamp", lampe: "lamp lightbulb", ampoule: "lightbulb", plafonnier: "ceiling-light", spot: "spotlight", ruban: "led-strip",
  volet: "window-shutter blinds", fenetre: "window", porte: "door", garage: "garage", portail: "gate", cuisine: "fridge stove countertop silverware", salon: "sofa television",
  chambre: "bed", bain: "shower bathtub", douche: "shower", toilettes: "toilet", bureau: "desk monitor", jardin: "flower tree grass", entree: "door coat-rack",
  chauffage: "radiator fire thermostat", temperature: "thermometer", humidite: "water-percent", meteo: "weather", soleil: "weather-sunny", nuit: "weather-night sleep",
  ventilateur: "fan", climatisation: "air-conditioner snowflake", prise: "power-plug power-socket", energie: "flash lightning-bolt", batterie: "battery",
  aspirateur: "robot-vacuum vacuum", musique: "music speaker", enceinte: "speaker", tele: "television", film: "movie", camera: "camera cctv", securite: "shield security",
  alarme: "alarm bell", serrure: "lock", cle: "key", poubelle: "trash-can delete", lessive: "washing-machine tumble-dryer", lave: "washing-machine dishwasher",
  maison: "home", voiture: "car", personne: "account", enfant: "baby human-child", chien: "dog", chat: "cat", piscine: "pool", eau: "water", imprimante: "printer",
  serveur: "server", reseau: "router-wireless lan", telephone: "cellphone phone", etage: "stairs floor-plan", escalier: "stairs", cafe: "coffee", canape: "sofa", lit: "bed" };

const newPage = (name, iconName) => ({ id: uid("pg"), name, icon: iconName, nav: true, maxWidth: 600, align: "center", cols: [[], []] });
const newPopup = (name) => ({ id: uid("pop"), name, icon: "dock-window", position: "bottom", timeout: 30, dim: true, wake: true, cols: [[]] });
const widgetsOf = (profile) => [...profile.pages, ...(profile.popups || [])].flatMap((g) => g.cols.flat()).flatMap((w) => [w, ...(w.items || [])]);
const domainOf = (id) => String(id).split(".")[0];
const plain = (text) => String(text).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
/** Noms des icônes « pack:nom » utilisées par un profil. */
const packIcons = (profile) => [...new Set([...profile.pages, ...(profile.popups || []), ...widgetsOf(profile).flatMap((w) => [w, ...(w.members || []), ...(w.rules || [])])]
  .map((x) => x.icon).filter((n) => n?.includes(":")))];
const isTemplate = (value) => /\{\{|\{%/.test(value || "");
const freshIds = (w) => { w.id = uid("w"); (w.items || []).forEach(freshIds); return w; };

class TabulaPanel extends HTMLElement {
  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    if (first) this.start();
    else this.livePreview();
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
    this.dropTemplates();
    clearInterval(this._timer);
    this._observer?.disconnect();
  }

  async start() {
    this.attachShadow({ mode: "open" });
    this.tab = "devices";
    this.side = "page";
    this.itab = "config";
    this.popupId = null;
    this.templates = {};
    this.sel = null;
    this.history = [];
    this.images = {};
    this.curves = {};
    this.shadowRoot.addEventListener("click", (e) => this.onClick(e));
    this.shadowRoot.addEventListener("change", (e) => this.onChange(e));
    this.shadowRoot.addEventListener("input", (e) => this.onInput(e));
    this.shadowRoot.addEventListener("pointerdown", (e) => this.onDown(e));
    this.shadowRoot.addEventListener("pointermove", (e) => this.onMove(e));
    this.shadowRoot.addEventListener("pointerup", () => this.onUp());
    this.shadowRoot.addEventListener("pointercancel", () => this.onUp());
    this.stylePart = "card";
    this.ruleOpen = -1;
    this.shadowRoot.addEventListener("focusin", (e) => this.openList(e.composedPath()[0]));
    this.shadowRoot.addEventListener("focusout", (e) => { if (this.list?.input === e.composedPath()[0]) this.closeList(); });
    this.shadowRoot.addEventListener("keydown", (e) => this.listKey(e));
    this.shadowRoot.addEventListener("scroll", (e) => { if (this.list && !this.list.box.contains(e.target)) this.placeList(); }, true);
    this.device = stored("device", "a9");
    this._observer = new ResizeObserver(() => this.fit());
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
    if (!this.dirty) {
      const current = this.profile?.id;
      this.profile = clone(this.info.profiles.find((p) => p.id === current) || this.info.profiles[0]);
      this.pageIndex = Math.min(this.pageIndex || 0, this.profile.pages.length - 1);
      this.history = [];
      this.saved = JSON.stringify(this.profile);
    }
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

  /** Le popup en cours d'édition, sinon rien. */
  get popup() {
    return (this.profile.popups || []).find((p) => p.id === this.popupId);
  }

  /** Ce qu'on édite : une page ou un popup, tous deux faits de colonnes. */
  get page() {
    return this.popup || this.profile.pages[this.pageIndex];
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

  /* ---------- modifications, annulation ---------- */
  /** À appeler avant toute modification : mémorise l'état pour « Annuler ». */
  snap(tag) {
    if (tag && tag === this._tag) return;
    this._tag = tag;
    this.history.push(JSON.stringify(this.profile));
    if (this.history.length > 60) this.history.shift();
  }

  get dirty() {
    return Boolean(this.profile) && JSON.stringify(this.profile) !== this.saved;
  }

  changed() {
    this.error = "";
    this.render();
  }

  undo() {
    if (!this.history.length) return;
    this.profile = JSON.parse(this.history.pop());
    this._tag = null;
    this.pageIndex = Math.min(this.pageIndex, this.profile.pages.length - 1);
    if (!this.popup) this.popupId = null;
    if (this.sel && !this.find(this.sel)) this.sel = null;
    this.render();
  }

  openProfile(profile) {
    this.profile = clone(profile);
    this.saved = JSON.stringify(profile);
    this.history = [];
    this._tag = null;
    this.pageIndex = 0;
    this.popupId = null;
    this.sel = null;
  }

  /** La tablette ne peut pas exécuter les packs d'icônes : on joint le dessin de chaque icône au profil. */
  async resolveIcons(profile) {
    const known = profile.icons || {};
    const icons = {};
    for (const name of packIcons(profile)) {
      const [prefix, short] = name.split(":");
      const get = window.customIcons?.[prefix]?.getIcon || window.customIconsets?.[prefix];
      let shape = null;
      try { shape = get && (await get(short)); } catch { /* pack indisponible */ }
      if (shape?.path) icons[name] = { path: shape.path, viewBox: shape.viewBox || "0 0 24 24", ...(shape.secondaryPath ? { secondary: shape.secondaryPath } : {}) };
      else if (known[name]) icons[name] = known[name];
    }
    if (Object.keys(icons).length) profile.icons = icons;
    else delete profile.icons;
  }

  async saveProfile(profile) {
    await this.resolveIcons(profile);
    await this.attempt(this.call("profile_save", { profile }));
    this.openProfile(profile);
    await this.load();
  }

  /* ---------- images et courbes pour l'aperçu ---------- */
  image(id) {
    if (!id) return "";
    if (this.images[id] === undefined) {
      this.images[id] = "";
      this.call("image_get", { image_id: id }).then(({ data }) => {
        this.images[id] = data ? `data:image/jpeg;base64,${data}` : "";
        this.renderPreview();
      }, () => {});
    }
    return this.images[id];
  }

  curve(entity, hours) {
    if (!entity) return null;
    const key = `${entity}|${hours}`;
    const known = this.curves[key];
    if (!known || Date.now() - known.at > 120000) {
      this.curves[key] = { at: Date.now(), values: known?.values };
      const start = new Date(Date.now() - hours * 3600000).toISOString();
      this._hass
        .callWS({ type: "history/history_during_period", start_time: start, entity_ids: [entity], minimal_response: true, no_attributes: true })
        .then((result) => {
          const known = (result[entity] || []).map((x) => ({ at: x.lu, v: Number(x.s) })).filter((x) => !isNaN(x.v));
          // comme la tablette : 60 valeurs à intervalles réguliers
          const from = Date.now() / 1000 - hours * 3600;
          let next = 0;
          const values = known.length && known[0].at
            ? Array.from({ length: 60 }, (_, i) => {
              while (next < known.length - 1 && known[next + 1].at <= from + (i * hours * 3600) / 59) next++;
              return known[next].v;
            })
            : known.map((x) => x.v);
          this.curves[key].values = values;
          this.renderPreview();
        }, () => {});
    }
    return this.curves[key].values;
  }

  /** Texte d'un champ à modèle : Home Assistant le calcule et prévient des changements. */
  renderText(source) {
    if (!isTemplate(source)) return source;
    let known = this.templates[source];
    if (!known) {
      known = this.templates[source] = { value: "" };
      known.unsubscribe = this._hass.connection
        ?.subscribeMessage((message) => {
          known.value = message.error ? "Erreur de modèle" : String(message.result).trim();
          this.renderPreview();
        }, { type: "render_template", template: source, report_errors: true })
        .catch(() => { known.value = "Erreur de modèle"; this.renderPreview(); });
    }
    return known.value;
  }

  dropTemplates() {
    for (const { unsubscribe } of Object.values(this.templates || {})) unsubscribe?.then((stop) => stop?.(), () => {});
    this.templates = {};
  }

  upload(file, done) {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const picture = new Image();
    picture.onload = async () => {
      const scale = Math.min(1, 1600 / Math.max(picture.width, picture.height));
      const canvas = document.createElement("canvas");
      canvas.width = picture.width * scale;
      canvas.height = picture.height * scale;
      canvas.getContext("2d").drawImage(picture, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      const data = canvas.toDataURL("image/jpeg", 0.85);
      const { id } = await this.attempt(this.call("image_save", { data: data.split(",")[1] }));
      this.images[id] = data;
      done(id);
    };
    picture.onerror = () => { this.error = "Image illisible."; this.render(); };
    picture.src = url;
  }

  /* ---------- rendu ---------- */
  render() {
    if (!this.info) {
      this.shadowRoot.innerHTML = `<p style="padding:20px">${esc(this.error || "Chargement…")}</p>`;
      return;
    }
    const scrolls = [...this.shadowRoot.querySelectorAll("[data-scroll]")].map((e) => [e.dataset.scroll, e.scrollTop]);
    const open = new Set([...this.shadowRoot.querySelectorAll("details[open]")].map((d) => d.dataset.key));
    const tabs = [["devices", "Tablettes"], ["dash", "Dashboards"], ["settings", "Réglages"]];
    const body = { devices: () => this.devicesView(), dash: () => this.dashView(), settings: () => this.settingsView() }[this.tab]();
    this.shadowRoot.innerHTML = `<style>${STYLE}${PREVIEW_CSS}</style>
      <header><ha-menu-button></ha-menu-button><h1>Tabula</h1>
        <nav>${tabs.map(([k, l]) => `<button data-tab="${k}" class="${this.tab === k ? "on" : ""}">${l}</button>`).join("")}</nav>
      </header>
      ${this.error ? `<div class="error">${esc(this.error)}</div>` : ""}
      <main class="${this.tab}">${body}</main>`;
    const menu = this.shadowRoot.querySelector("ha-menu-button");
    menu.hass = this._hass;
    menu.narrow = this._narrow;
    for (const details of this.shadowRoot.querySelectorAll("details")) details.open = open.has(details.dataset.key);
    for (const [key, top] of scrolls) {
      const el = this.shadowRoot.querySelector(`[data-scroll="${key}"]`);
      if (el) el.scrollTop = top;
    }
    if (this.picker) this.shadowRoot.append(this.picker.box);
    this.closeList();
    for (const input of this.shadowRoot.querySelectorAll("input[list]")) {
      // la liste de recherche remplace les suggestions du navigateur
      input.dataset.list = input.getAttribute("list");
      input.removeAttribute("list");
      input.autocomplete = "off";
    }
    this._observer.disconnect();
    if (this.tab === "dash") {
      this._observer.observe(this.shadowRoot.getElementById("stage"));
      this.renderPreview();
    }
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
      <p class="muted">Les profils se créent dans l'onglet Dashboards.</p>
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

  devices() {
    const sizes = this.info.devices
      .filter((d) => /^\d+x\d+$/.test(d.screen_size || ""))
      .map((d) => [d.id, [d.name, ...d.screen_size.split("x").map(Number)]]);
    // l'aperçu suit le sens choisi pour le profil, quelle que soit la façon dont la tablette est tenue aujourd'hui
    const portrait = this.profile?.style?.orientation === "portrait";
    return Object.fromEntries(Object.entries({ ...DEVICES, ...Object.fromEntries(sizes) }).map(([key, [name, a, b]]) =>
      [key, [name, portrait ? Math.min(a, b) : Math.max(a, b), portrait ? Math.max(a, b) : Math.min(a, b)]]));
  }

  dashView() {
    const p = this.profile, g = this.page;
    const devices = this.devices();
    if (!devices[this.device]) this.device = "a9";
    const found = this.sel && this.find(this.sel);
    const users = this.info.devices.filter((d) => d.profile === p.id).map((d) => d.name);
    const profiles = this.info.profiles.some((x) => x.id === p.id) ? this.info.profiles : [...this.info.profiles, p];
    return `<section class="card bar">
        <label><span>Profil${users.length ? ` · ${esc(users.join(", "))}` : " · aucune tablette"}</span><select data-nav="profile">${profiles.map((x) => option(x.id, x.id === p.id ? p.name : x.name, p.id)).join("")}</select></label>
        <button data-act="new-profile">${icon("plus")} Nouveau profil</button>
        <button data-act="dup-profile">Dupliquer</button>
        <button data-act="del-profile" ${this.info.profiles.length > 1 ? "" : "disabled"}>${this.armed === "profile" ? "Confirmer ?" : "Supprimer"}</button>
        <span class="grow"></span>
        <label><span>Aperçu</span><select data-nav="device">${Object.entries(devices).map(([k, d]) => option(k, d[0], this.device)).join("")}</select></label>
        <label><span>Tablette</span><select data-orientation>${[["landscape", "Horizontale"], ["portrait", "Verticale"]].map(([v, l]) => option(v, l, p.style?.orientation || "landscape")).join("")}</select></label>
        <button data-act="undo" ${this.history.length ? "" : "disabled"} title="Annuler la dernière modification">${icon("undo")}</button>
        <button data-act="cancel" ${this.dirty ? "" : "disabled"}>Tout annuler</button>
        <button class="primary" data-act="save" ${this.dirty ? "" : "disabled"}>Enregistrer et envoyer</button>
      </section>
      <div class="pages">${p.pages.map((x, i) => `<button data-page="${i}" class="${!this.popupId && i === this.pageIndex ? "on" : ""}">${icon(x.icon || "file")} ${esc(x.name)}</button>`).join("")}
        <button data-act="add-page">+ Page</button>
        <span class="sep">Popups</span>
        ${(p.popups || []).map((x) => `<button data-popup="${esc(x.id)}" class="${x.id === this.popupId ? "on" : ""}">${icon(x.icon || "dock-window")} ${esc(x.name)}</button>`).join("")}
        <button data-act="add-popup">+ Popup</button></div>
      <div class="editor">
        <aside class="card palette" data-scroll="palette">${CATEGORIES.map((c) => `<h3>${c}</h3><div>${Object.entries(TYPES).filter(([, t]) => t.cat === c).map(([k, t]) => `<button data-add="${k}">${icon(t.i)}<span>${t.n}</span></button>`).join("")}</div>`).join("")}</aside>
        <div class="center">
          <div class="bar tools">
            <span class="set">Colonnes ${(this.popup ? [1, 2, 3] : [1, 2, 3, 4, 5, 6]).map((n) => `<button data-cols="${n}" class="${g.cols.length === n ? "on" : ""}">${n}</button>`).join("")}</span>
            ${this.popup ? "" : `<label class="inline">Largeur max <input type="range" data-live="page.maxWidth" min="280" max="1000" step="20" value="${g.maxWidth || 1000}"><output>${g.maxWidth ? `${g.maxWidth} px` : "sans limite"}</output></label>
            <span class="set">${[["start", "format-horizontal-align-left", "À gauche"], ["center", "format-horizontal-align-center", "Centré"], ["spread", "arrow-expand-horizontal", "Réparti"]].map(([v, i, l]) => `<button data-align="${v}" title="${l}" class="${(g.align || "center") === v ? "on" : ""}">${icon(i)}</button>`).join("")}</span>
            ${g.cols.length > 1 ? `<span class="set">Largeurs ${g.cols.map((_, i) => `<select data-width="${i}" aria-label="Largeur de la colonne ${i + 1}">${WIDTHS.map(([v, l]) => option(v, l, g.widths?.[i] || 1)).join("")}</select>`).join("")}</span>` : ""}
            ${p.pages.length > 1 ? '<button data-act="cols-all">Appliquer à toutes les pages</button>' : ""}`}
          </div>
          ${p.style?.orientation === "portrait" && !this.popup && g.cols.length > 2 ? '<p class="muted">En vertical, plus de 2 colonnes deviennent étroites sur une tablette.</p>' : ""}
          <div id="stage"><div id="device"></div></div>
          <p class="muted">Glisse un widget depuis la liste ou sur l'écran, y compris dans une carte groupe. Les états affichés sont ceux de ta maison ; toucher l'aperçu ne commande rien. Un widget pâle est masqué en ce moment par sa condition.</p>
        </div>
        <aside class="card inspector" data-scroll="inspector">${found ? this.inspector(found) : this.sidePanel()}</aside>
      </div>`;
  }

  sidePanel() {
    const tabs = `<div class="set">${[["page", this.popup ? "Popup" : "Page"], ["style", "Profil et style"]].map(([k, l]) => `<button data-side="${k}" class="${this.side === k ? "on" : ""}">${l}</button>`).join("")}</div>`;
    const p = this.profile, g = this.page, style = p.style || {};
    if (this.side === "page" && this.popup) return tabs + this.popupFields(this.popup);
    if (this.side === "page") {
      return `${tabs}
        ${input("Nom", "page.name", g.name)}
        ${this.iconPicker("page", g.icon)}
        ${this.pageList()}
        ${p.pages.length > 1 ? `<button data-act="del-page">${this.armed === "page" ? "Confirmer ?" : "Supprimer la page"}</button>` : ""}`;
    }
    return `${tabs}
      ${input("Nom du profil", "profile.name", p.name)}
      ${select("Fond", "style.bg", style.bg || "aubergine", [...Object.entries(BACKGROUNDS).map(([k, b]) => [k, b[0]]), ["halo", "Dégradé deux côtés"], ["custom", "Dégradé haut → bas"], ["image", "Mon image"]])}
      ${style.bg === "halo" ? this.haloFields(style) : ""}
      ${style.bg === "image" ? this.imageField("style", "Image de fond", style.image) : ""}
      ${style.bg === "custom" ? this.colorField("style", "bg_color", "Couleur du fond (haut)", style.bg_color) + this.colorField("style", "bg_color2", "Couleur du fond (bas)", style.bg_color2) : ""}
      ${select("Dock (barre des pages)", "style.nav", style.nav || "bottom", [["bottom", "En bas"], ["top", "En haut"], ["left", "À gauche"], ["none", "Masqué (bouton accueil)"]])}
      ${this.colorField("style", "accent", "Couleur d'accent", style.accent || "#2196f3")}
      <h3>Thème des widgets</h3>
      ${this.colorField("style", "card_color", "Couleur des cartes", style.card_color)}
      ${this.colorField("style", "text_color", "Couleur du texte", style.text_color)}
      ${this.colorField("style", "border_color", "Bordure des cartes", style.border_color)}
      ${range("Opacité des cartes", "style.card", style.card ?? 45, 0, 100)}
      ${range("Arrondi", "style.radius", style.radius ?? 20, 0, 40)}
      ${range("Taille du contenu", "style.size", style.size || 100, 80, 140, 5)}
      <h3>Couleurs des éléments</h3>
      ${ELEMENTS.map(([key, label]) => this.colorField("style", key, label, style[key])).join("")}`;
  }

  haloFields(style) {
    const v = { ...HALO, ...style };
    return this.colorField("style", "halo_base", "Couleur de base", v.halo_base)
      + [["left", "Côté gauche"], ["right", "Côté droit"]].map(([side, label]) => `<div class="sub">
        ${this.colorField("style", `halo_${side}`, `${label} : couleur`, v[`halo_${side}`])}
        ${range("Puissance (étendue)", `style.halo_${side}_size`, v[`halo_${side}_size`], 20, 150, 5)}
        ${range("Opacité", `style.halo_${side}_power`, v[`halo_${side}_power`], 0, 100, 5)}
        ${range("Hauteur (haut → bas)", `style.halo_${side}_y`, v[`halo_${side}_y`], 0, 100, 5)}</div>`).join("")
      + `<label><span>Repartir d'un fond existant</span><select data-halofrom><option value="">Choisir…</option>${Object.entries(BACKGROUNDS).map(([k, b]) => option(k, b[0], "")).join("")}</select></label>`;
  }

  popupFields(popup) {
    const trigger = popup.trigger || {};
    const yesNo = [[1, "Oui"], [0, "Non"]];
    return `${input("Nom", "popup.name", popup.name)}
      ${this.iconPicker("page", popup.icon)}
      ${select("Position", "popup.position", popup.position || "bottom", [["bottom", "En bas"], ["center", "Au centre"], ["right", "À droite"], ["full", "Plein écran"]])}
      ${select("Fermeture automatique", "popup.timeout", popup.timeout ?? 30, [[0, "Jamais"], [15, "Après 15 s"], [30, "Après 30 s"], [60, "Après 1 min"], [300, "Après 5 min"]])}
      ${select("Assombrir la page derrière", "popup.dim", popup.dim === false ? 0 : 1, yesNo)}
      <h3>Ouverture</h3>
      ${select("Icône dans le dock", "popup.dock", popup.dock ? 1 : 0, yesNo)}
      ${this.entityInput("Quand cette entité change (facultatif)", "popup.trigger.entity", trigger.entity, [])}
      ${trigger.entity ? input("…et passe à l'état", "popup.trigger.state", trigger.state || "on") + '<p class="muted">Se referme quand l\'entité quitte cet état.</p>' : ""}
      ${select("Allumer l'écran s'il est éteint", "popup.wake", popup.wake === false ? 0 : 1, yesNo)}
      <p class="muted">Autres déclencheurs : l'action « Ouvrir un popup » d'un widget (onglet Actions), et la liste « Popup » de chaque tablette dans Home Assistant, pour les automatisations.</p>
      <button data-act="del-popup">${this.armed === "popup" ? "Confirmer ?" : "Supprimer le popup"}</button>`;
  }

  iconPicker(target, current) {
    return `<div class="field"><span>Icône</span><div class="iconfield"><button data-openicons="${target}">${icon(current || "help")} <span>${esc(current || "Par défaut")}</span></button>
      ${current ? `<button data-noicon="${target}" title="Icône par défaut">${icon("close")}</button>` : ""}</div></div>`;
  }

  /** Objet qui porte une icône : le widget choisi, la page, ou un membre du widget. */
  iconTarget(target) {
    const [scope, index] = target.split(":");
    if (scope === "page") return this.page;
    const w = this.find(this.sel).w;
    if (scope === "rule") return w.rules[Number(index)];
    return scope === "member" ? w.members[Number(index)] : w;
  }

  async openIcons(target) {
    const { MDI_NAMES } = await import("./mdi-names.js?v=0.7.1");
    this.closeIcons();
    const box = document.createElement("div");
    box.className = "picker";
    box.innerHTML = `<div class="card sheet"><div class="row"><input data-search placeholder="Chercher : lampe, volet, sofa…" aria-label="Chercher une icône"><button data-closeicons>Fermer</button></div><p class="muted"></p><div class="icons"></div></div>`;
    // packs ajoutés à Home Assistant (hue, etc.)
    const packs = {};
    for (const [prefix, pack] of Object.entries(window.customIcons || {})) {
      try {
        const list = await pack.getIconList?.();
        if (list?.length) packs[prefix] = list.map((x) => `${prefix}:${x.name}`);
      } catch { /* pack illisible */ }
    }
    this.picker = { box, target, names: [...MDI_NAMES.split(" "), ...Object.values(packs).flat()] };
    if (Object.keys(packs).length) box.querySelector("input").insertAdjacentHTML("afterend",
      `<select data-pack aria-label="Pack d'icônes"><option value="">Tous les packs</option><option value="mdi">mdi</option>${Object.keys(packs).map((p) => `<option>${esc(p)}</option>`).join("")}</select>`);
    this.shadowRoot.append(box);
    this.searchIcons("");
    box.querySelector("input").focus();
  }

  searchIcons(text) {
    const { box, names } = this.picker;
    const query = plain(text.trim());
    const pack = box.querySelector("[data-pack]")?.value || "";
    const short = (n) => n.slice(n.indexOf(":") + 1).toLowerCase();
    const pool = !pack ? names : names.filter((n) => (pack === "mdi" ? !n.includes(":") : n.startsWith(`${pack}:`)));
    let found = pack && pack !== "mdi" ? pool : ICONS;
    if (query) {
      const words = [query.replace(/^mdi:/, ""), ...Object.entries(FRENCH).filter(([fr]) => fr.startsWith(query)).flatMap(([, en]) => en.split(" "))];
      // les noms qui commencent par le mot cherché d'abord
      found = [...new Set(words.flatMap((w) => pool.filter((n) => short(n).startsWith(w))).concat(words.flatMap((w) => pool.filter((n) => n.toLowerCase().includes(w)))))];
    }
    box.querySelector("p").textContent = !query && found === ICONS ? "Icônes courantes. Tape un mot pour chercher dans toute la bibliothèque." : found.length > 240 ? `${found.length} résultats, 240 affichés : précise la recherche.` : `${found.length} résultat(s)`;
    box.querySelector(".icons").innerHTML = found.slice(0, 240).map((n) => `<button data-pick="${n}" title="${n}">${icon(n)}<small>${n}</small></button>`).join("");
  }

  closeIcons() {
    this.picker?.box.remove();
    this.picker = null;
  }

  memberFields(w, label) {
    const name = (id) => this._hass.states[id]?.attributes.friendly_name || id;
    const list = w.members || [];
    const rest = this.entityList(["light"]).filter((e) => e !== w.entity && !list.some((m) => m.entity === e));
    return `<div class="field"><span>${esc(label)}</span>
      ${list.map((m, i) => `<details data-key="member-${m.entity}"><summary>${esc(m.name || name(m.entity))}</summary>
        ${input("Nom", `w.member.${i}.name`, m.name || "")}
        ${this.iconPicker(`member:${i}`, m.icon)}
        <div class="field"><span>Couleur de l'icône</span><div class="swatches"><input type="color" data-k="w.member.${i}.color" value="${m.color || "#ffc107"}" aria-label="Couleur">${m.color ? `<button data-mclear="${i}">Celle de la lumière</button>` : ""}</div></div>
        <div class="moves"><button data-mmove="${i}:-1" title="Monter">${icon("arrow-up")}</button><button data-mmove="${i}:1" title="Descendre">${icon("arrow-down")}</button><button data-mdel="${i}">Retirer</button></div></details>`).join("")}
      <input data-addmember list="list-members" placeholder="Ajouter une lumière…"><datalist id="list-members">${rest.map((e) => `<option value="${esc(e)}">${esc(name(e))}</option>`).join("")}</datalist></div>`;
  }

  pageList() {
    const pages = this.profile.pages;
    return `<div class="field"><span>Pages : ordre, et présence dans le dock (la première s'affiche au démarrage)</span>
      ${pages.map((x, i) => `<div class="row pagerow"><input type="checkbox" data-dock="${i}" ${x.nav === false ? "" : "checked"} title="Dans le dock" aria-label="${esc(x.name)} dans le dock">
        <span class="${i === this.pageIndex ? "cur" : ""}">${icon(x.icon || "file")} ${esc(x.name)}</span>
        <button data-pmove="${i}:-1" ${i ? "" : "disabled"} title="Monter">${icon("arrow-up")}</button><button data-pmove="${i}:1" ${i < pages.length - 1 ? "" : "disabled"} title="Descendre">${icon("arrow-down")}</button></div>`).join("")}</div>`;
  }

  movePage(from, to) {
    const pages = this.profile.pages;
    if (from === to || !pages[from] || !pages[to]) return;
    this.snap();
    const current = pages[this.pageIndex];
    pages.splice(to, 0, ...pages.splice(from, 1));
    this.pageIndex = pages.indexOf(current);
    this.changed();
  }

  /** Une pastille par couleur ; elle ouvre la palette. */
  colorField(scope, key, label, current) {
    const path = `${scope}.${key}`;
    const open = this.palette === path;
    return `<div class="field"><div class="colorrow"><span>${esc(label)}</span><button class="swatch ${current ? "" : "unset"}" ${current ? `style="background:${current}"` : ""} data-palette="${path}" title="${current || "Par défaut"}" aria-label="${esc(label)}" aria-expanded="${open}"></button></div>
      ${open ? `<div class="swatches">${ACCENTS.map((c) => `<button class="swatch ${c === current ? "on" : ""}" style="background:${c}" data-color="${path}:${c}" title="${c}"></button>`).join("")}
      <input type="color" data-k="${path}" value="${current || "#ffffff"}" aria-label="Autre couleur">
      ${current ? `<button data-color="${path}:">Par défaut</button>` : ""}</div>` : ""}</div>`;
  }

  /* ---------- liste avec recherche (entités, actions, sources) ---------- */
  openList(input) {
    if (!input?.dataset?.list) return;
    const source = this.shadowRoot.getElementById(input.dataset.list);
    if (!source) return;
    this.closeList();
    const items = [...source.options].map((o) => {
      const value = o.value;
      const name = o.textContent && o.textContent !== value ? o.textContent : "";
      return { value, name, search: plain(`${value} ${name}`) };
    });
    const box = document.createElement("div");
    box.className = "drop";
    box.addEventListener("pointerdown", (e) => {
      const row = e.composedPath().find((n) => n.dataset?.i !== undefined);
      e.preventDefault(); // le champ garde le focus
      if (row) this.choose(Number(row.dataset.i));
    });
    this.shadowRoot.append(box);
    this.list = { input, box, items, found: [], at: -1 };
    this.filterList("");
  }

  filterList(text) {
    const list = this.list;
    if (!list) return;
    const words = plain(text).split(/\s+/).filter(Boolean);
    const found = list.items.filter((x) => words.every((w) => x.search.includes(w)));
    if (list.items.some((x) => x.name)) found.sort((a, b) => (a.name || a.value).localeCompare(b.name || b.value, "fr"));
    list.found = found.slice(0, 100);
    list.at = words.length && found.length ? 0 : -1;
    list.box.innerHTML = list.found.map((x, i) => `<div class="opt ${i === list.at ? "at" : ""}" data-i="${i}"><b>${esc(x.name || x.value)}</b>${x.name ? `<small>${esc(x.value)}</small>` : ""}</div>`).join("")
      + (found.length > 100 ? `<p>${found.length - 100} autres : précise la recherche.</p>` : found.length ? "" : "<p>Aucun résultat.</p>");
    this.placeList();
  }

  placeList() {
    const { input, box } = this.list;
    const r = input.getBoundingClientRect();
    const below = window.innerHeight - r.bottom - 8;
    const up = below < 220 && r.top > below;
    const width = Math.max(r.width, 280);
    Object.assign(box.style, { left: `${Math.max(8, Math.min(r.left, window.innerWidth - width - 8))}px`, width: `${width}px`,
      maxHeight: `${Math.min(340, up ? r.top - 8 : below)}px`, top: up ? "auto" : `${r.bottom + 2}px`, bottom: up ? `${window.innerHeight - r.top + 2}px` : "auto" });
  }

  listKey(event) {
    const input = event.composedPath()[0];
    if (!this.list || this.list.input !== input) {
      if (event.key === "ArrowDown") this.openList(input);
      return;
    }
    const { found, box, at } = this.list;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!found.length) return;
      this.list.at = event.key === "ArrowDown" ? (at + 1) % found.length : (at <= 0 ? found.length : at) - 1;
      box.querySelectorAll(".opt").forEach((o, i) => o.classList.toggle("at", i === this.list.at));
      box.querySelector(".at")?.scrollIntoView({ block: "nearest" });
    } else if (event.key === "Enter" && at >= 0) { event.preventDefault(); this.choose(at); }
    else if (event.key === "Escape") this.closeList();
  }

  choose(index) {
    const { input, found } = this.list;
    input.value = found[index].value;
    this.closeList();
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }

  closeList() {
    this.list?.box.remove();
    this.list = null;
  }

  imageField(scope, label, current) {
    const url = this.image(current);
    return `<div class="field"><span>${esc(label)}</span>${url ? `<img class="thumb" src="${url}" alt="">` : ""}
      <input type="file" accept="image/*" data-image="${scope}">${current ? `<button data-noimage="${scope}">Retirer l'image</button>` : ""}</div>`;
  }

  entityList(domains) {
    return Object.keys(this._hass.states)
      .filter((e) => !domains.length || domains.includes(e.split(".")[0]))
      .sort();
  }

  entityInput(label, key, current, domains, placeholder = "Rechercher…") {
    const list = `list-${key.replace(/\W/g, "-")}`;
    return field(label, `<input data-k="${key}" data-entity list="${list}" value="${esc(current || "")}" placeholder="${esc(placeholder)}">
      <datalist id="${list}">${this.entityList(domains).map((e) => `<option value="${esc(e)}">${esc(this._hass.states[e].attributes.friendly_name || e)}</option>`).join("")}</datalist>`);
  }

  entityMany(label, key, current, domains) {
    const name = (e) => this._hass.states[e]?.attributes.friendly_name || e;
    const rest = this.entityList(domains).filter((e) => !current.includes(e));
    return `<div class="field"><span>${esc(label)}</span>
      ${current.map((e, i) => `<div class="row"><span title="${esc(e)}">${esc(name(e))}</span><button data-drop="${key}:${i}" title="Retirer">${icon("close")}</button></div>`).join("")}
      <input data-push="${key}" list="list-${key}" placeholder="Ajouter…"><datalist id="list-${key}">${rest.map((e) => `<option value="${esc(e)}">${esc(name(e))}</option>`).join("")}</datalist></div>`;
  }

  widgetField(w, [key, label, kind, extra, when]) {
    if (when && !when(w)) return "";
    switch (kind) {
      case "bool": return select(label, `w.${key}`, (w[key] ?? extra) ? 1 : 0, [[1, "Oui"], [0, "Non"]]);
      case "select": return select(label, `w.${key}`, w[key] ?? extra[0][0], extra);
      case "number": return select(label, `w.${key}`, w[key] ?? 24, extra);
      case "int": return input(label, `w.${key}`, w[key] ?? "", `type="number" min="${extra[0]}" max="${extra[1]}"`);
      case "text": return input(label, `w.${key}`, w[key] || "");
      case "template": return this.templateField(label, key, w[key]);
      case "entity": return this.entityInput(label, `w.${key}`, w[key], extra);
      case "entities": return this.entityMany(label, key, w[key] || [], extra);
      case "color": return this.colorField("w", key, label, w[key]);
      case "range": return field(`${label} : ${w[key] ?? extra[2]}`, `<input type="range" data-k="w.${key}" min="${extra[0]}" max="${extra[1]}" value="${w[key] ?? extra[2]}">`);
      case "image": return this.imageField("w", label, w[key]);
      case "members": return this.memberFields(w, label);
      case "page": return select(label, "w._page", w.tap_action?.action === "navigate" ? w.tap_action.page : "", [["", "Aucune"], ...this.profile.pages.map((x) => [x.id, x.name])]);
      case "source": {
        const attrs = this._hass.states[w.entity]?.attributes;
        const list = attrs?.source_list || attrs?.options || [];
        return field(label, `<input data-k="w.${key}" list="sources" value="${esc(w[key] || "")}"><datalist id="sources">${list.map((s) => `<option value="${esc(s)}"></option>`).join("")}</datalist>`);
      }
      default: return "";
    }
  }

  /** Texte libre, ou modèle Jinja comme dans les cartes de Home Assistant. */
  templateField(label, key, current) {
    const rows = Math.min(8, Math.max(1, (current || "").split("\n").length));
    const shown = isTemplate(current) ? `<small class="muted">Résultat : ${esc(this.renderText(current) || "…")}</small>` : "";
    return `<label><span>${esc(label)}</span><textarea data-k="w.${key}" rows="${rows}" spellcheck="false" placeholder="Texte, ou modèle {{ … }}">${esc(current || "")}</textarea>${shown}</label>`;
  }

  actionFields(w, [gesture, label]) {
    const config = w[`${gesture}_action`];
    const key = `w.${gesture}_action`;
    let html = select(label, `${key}.action`, config?.action || "", [["", `Par défaut : ${defaultAction(w.type, gesture)}`], ...ACTIONS]);
    if (!config) return html;
    let detail = "";
    if (config.action === "navigate")
      detail = select("Page", `${key}.page`, config.page || "", this.profile.pages.map((x) => [x.id, x.name]));
    if (config.action === "popup") {
      const popups = this.profile.popups || [];
      detail = popups.length ? select("Popup", `${key}.popup`, config.popup || "", popups.map((x) => [x.id, x.name]))
        : '<p class="muted">Crée d\'abord un popup avec « + Popup » au-dessus de l\'écran.</p>';
    }
    if (config.action === "toggle" || config.action === "more-info")
      detail = this.entityInput(config.action === "toggle" ? "Entité (vide : celle du widget)" : "Entité montrée (vide : celle du widget)", `${key}.entity`, config.entity, []);
    if (config.action === "perform-action") {
      const services = Object.entries(this._hass.services || {}).flatMap(([d, list]) => Object.keys(list).map((s) => `${d}.${s}`)).sort();
      detail = field("Action", `<input data-k="${key}.service" list="services" value="${esc(config.service || "")}" placeholder="ex. script.turn_on">
          <datalist id="services">${services.map((s) => `<option value="${s}"></option>`).join("")}</datalist>`)
        + this.entityInput("Cible (facultatif)", `${key}.target`, config.target, [])
        + field("Données (JSON, facultatif)", `<textarea data-k="${key}.data" rows="3" spellcheck="false">${config.data ? esc(JSON.stringify(config.data, null, 1)) : ""}</textarea>`);
    }
    return `${html}${detail ? `<div class="sub">${detail}</div>` : ""}`;
  }

  inspector({ w, group }) {
    const type = TYPES[w.type];
    const filled = (key) => w[key] !== undefined && w[key] !== "";
    const tabs = [["config", "Configuration"], ...(w.type === "group" ? [] : [["actions", "Actions"]]), ["style", "Style"], ...(w.type === "group" ? [] : [["states", "États"]]), ["visible", "Visibilité"]];
    const tab = tabs.some(([k]) => k === this.itab) ? this.itab : "config";
    const fields = type.f || [];
    const styled = fields.filter(([key]) => STYLE_KEYS.includes(key));
    const look = APPEARANCE.filter(([key]) => !(w.type === "banner" && key === "text_color"));
    const elements = ELEMENTS.filter(([, , types]) => types.includes(w.type));
    // un point signale un onglet personnalisé
    const marked = {
      actions: GESTURES.some(([g]) => w[`${g}_action`]),
      style: [...look, ...elements].some(([key]) => filled(key)),
      states: Boolean(w.rules?.length),
      visible: Boolean(w.visible?.entity),
    };
    let body = "";
    if (tab === "config") {
      if (type.d) body += this.entityInput(w.type === "toggle" ? "Entité (facultative)" : "Entité", "w.entity", w.entity, type.d);
      if (!type.noName) body += TEMPLATE_TYPES.includes(w.type) ? this.templateField(type.name || "Nom affiché", "name", w.name) : input(type.name || "Nom affiché", "w.name", w.name || "");
      body += fields.filter(([key]) => !STYLE_KEYS.includes(key)).map((f) => this.widgetField(w, f)).join("");
      body += select("Largeur", "w.span", w.span ?? 12, type.spans || SPANS);
      if (!type.noIcon) body += this.iconPicker("w", w.icon);
    } else if (tab === "actions") {
      body = GESTURES.map((g) => this.actionFields(w, g)).join("")
        + select("Droit sur la tablette", "w.perm", w.perm || "cmd", [["read", "Lecture seule"], ["cmd", "Commande"], ["pin", "Commande avec code PIN"]]);
    } else if (tab === "style") {
      const style = this.profile.style || {};
      const fallback = { card_opacity: style.card ?? 45, radius: style.radius ?? 20 };
      const all = [...styled, ...look, ...elements.map(([key, label]) => [key, label, "color"])];
      const parts = PARTS.filter(([part]) => all.some(([key]) => partOf(key) === part));
      const part = parts.some(([p]) => p === this.stylePart) ? this.stylePart : parts[0]?.[0];
      body = `<div class="parts">${parts.map(([p, l]) => `<button data-part="${p}" class="${p === part ? "on" : ""}">${l}${all.some(([key]) => partOf(key) === p && filled(key)) ? " •" : ""}</button>`).join("")}</div>`
        + all.filter(([key]) => partOf(key) === part).map(([key, label, kind, extra]) =>
          this.widgetField(w, [key, label, kind, kind === "range" && key in fallback ? [extra[0], extra[1], fallback[key]] : extra])).join("")
        + (marked.style ? '<button data-act="theme-reset">Reprendre le thème du dashboard</button>' : '<p class="muted">Sans réglage ici, le widget suit le thème du dashboard.</p>');
    } else if (tab === "states") {
      body = this.rulesView(w);
    } else {
      const rule = w.visible || {};
      body = this.entityInput("Afficher seulement si…", "w.visible.entity", rule.entity, [])
        + (rule.entity ? select("Condition", "w.visible.invert", rule.invert ? 1 : 0, [[0, "est égal à"], [1, "est différent de"]]) + input("État", "w.visible.state", rule.state || "on") : "");
    }
    return `<h2>${icon(type.i)} ${type.n}</h2>${group ? '<p class="muted">Dans une carte groupe.</p>' : ""}
      <div class="itabs">${tabs.map(([k, l]) => `<button data-itab="${k}" class="${k === tab ? "on" : ""}">${l}${marked[k] ? "<i></i>" : ""}</button>`).join("")}</div>
      ${body}
      <div class="moves">
      <button data-act="up" title="Monter">${icon("arrow-up")}</button><button data-act="down" title="Descendre">${icon("arrow-down")}</button>
      ${group ? "" : `<button data-act="left" title="Colonne de gauche">${icon("arrow-left")}</button><button data-act="right" title="Colonne de droite">${icon("arrow-right")}</button>`}
      <button data-act="dup">Dupliquer</button><button data-act="del">Retirer</button><button data-act="close">Fermer</button></div>`;
  }

  /* ---------- apparence selon un état ---------- */
  rulesView(w) {
    const rules = w.rules || [];
    const name = (id) => this._hass.states[id]?.attributes.friendly_name || id;
    const live = activeRule(w, this._hass.states);
    const card = (rule, i) => {
      const open = this.ruleOpen === i;
      const entity = rule.entity || w.entity;
      const state = this._hass.states[entity];
      const domain = entity ? domainOf(entity) : "";
      const usual = { cover: ["open", "closed", "opening", "closing"], climate: ["off", "heat", "cool", "auto"], media_player: ["playing", "paused", "idle", "off"], vacuum: ["docked", "cleaning", "returning", "paused", "error"], person: ["home", "not_home"], device_tracker: ["home", "not_home"], lock: ["locked", "unlocked"], sensor: [] }[domain] || ["on", "off"];
      const values = [...new Set([...usual, ...(state?.attributes.options || []), ...(state ? [state.state] : []), "unavailable"])];
      const changes = RULE_CHANGES.filter(([, , , , types]) => !types || types.includes(w.type));
      const set = changes.filter(([key]) => rule[key] !== undefined);
      const rest = changes.filter(([key]) => rule[key] === undefined);
      const change = ([key, label, kind]) => `<div class="change">${
        kind === "color" ? this.colorField(`r${i}`, key, label, rule[key])
        : kind === "icon" ? this.iconPicker(`rule:${i}`, rule.icon)
        : kind === "anim" ? select(label, `r${i}.anim`, rule.anim, [["pulse", "Clignote"], ["spin", "Tourne"], ["none", "Aucune"]])
        : kind === "hide" ? `<div class="colorrow"><span>${esc(label)}</span></div>`
        : input(label, `r${i}.secondary`, rule.secondary)
      }<button data-rdrop="${i}:${key}" title="Retirer ce changement">${icon("close")}</button></div>`;
      const summary = `${rule.entity ? name(rule.entity) : "l'état"} ${RULE_OPS.find(([op]) => op === (rule.op || "eq"))[1]} « ${rule.value ?? ""} »`;
      return `<div class="rule ${open ? "open" : ""}">
        <button class="rulehead" data-rule="${i}" aria-expanded="${open}"><span>Si ${esc(summary)}</span>${i === live ? "<em>active</em>" : ""}</button>
        ${open ? `${this.entityInput("Entité observée", `r${i}.entity`, rule.entity, [], w.entity ? `Celle du widget (${name(w.entity)})` : "Choisir une entité…")}
          <div class="when">${select("Condition", `r${i}.op`, rule.op || "eq", RULE_OPS)}
          ${field("Valeur", `<input data-k="r${i}.value" list="list-values-${i}" value="${esc(rule.value ?? "")}">`)}<datalist id="list-values-${i}">${values.map((v) => `<option value="${esc(v)}"></option>`).join("")}</datalist></div>
          <p class="muted">${state ? `État actuel : ${esc(state.state)}` : "Pas d'entité : la règle ne s'applique pas."}</p>
          <h3>Alors…</h3>
          ${set.map(change).join("") || '<p class="muted">Aucun changement pour l\'instant.</p>'}
          ${rest.length ? `<select data-radd="${i}" aria-label="Ajouter un changement"><option value="">+ Ajouter un changement</option>${rest.map(([key, label]) => `<option value="${key}">${esc(label)}</option>`).join("")}</select>` : ""}
          <div class="moves"><button data-rmove="${i}:-1" ${i ? "" : "disabled"} title="Monter">${icon("arrow-up")}</button><button data-rmove="${i}:1" ${i < rules.length - 1 ? "" : "disabled"} title="Descendre">${icon("arrow-down")}</button><button data-rdel="${i}">Supprimer la règle</button></div>` : ""}
      </div>`;
    };
    return `<p class="muted">La première règle vraie s'applique. L'aperçu montre la règle ouverte.</p>
      ${rules.map(card).join("")}
      <button data-act="add-rule">${icon("plus")} Nouvelle règle</button>`;
  }

  /* ---------- aperçu ---------- */
  renderPreview() {
    const host = this.shadowRoot.getElementById("device");
    if (!host) return;
    const tops = [...host.querySelectorAll(".col")].map((c) => c.scrollTop);
    const assets = { image: (id) => this.image(id), history: (entity, hours) => this.curve(entity, hours), text: (source) => this.renderText(source),
      // la règle en cours d'édition est montrée même si elle n'est pas vraie
      force: this.itab === "states" && this.sel && this.ruleOpen >= 0 ? { id: this.sel, index: this.ruleOpen } : null };
    host.innerHTML = screenHTML(this.profile, this.pageIndex, this._hass, this.sel, this.devices()[this.device], assets, this.popup);
    host.querySelectorAll(".col").forEach((c, i) => (c.scrollTop = tops[i] || 0));
    this._seen = this.entityStates();
    this.fit();
  }

  fit() {
    const stage = this.shadowRoot.getElementById("stage");
    const host = this.shadowRoot.getElementById("device");
    if (!stage || !host) return;
    const [, width, height] = this.devices()[this.device];
    const scale = Math.min(stage.clientWidth / (width + 44), Math.max(360, window.innerHeight - 290) / (height + 44));
    host.style.transform = `scale(${scale})`;
    host.style.left = `${Math.max(0, (stage.clientWidth - (width + 44) * scale) / 2)}px`;
    stage.style.height = `${(height + 44) * scale}px`;
  }

  entityStates() {
    const ids = [...this.profile.pages[this.pageIndex].cols, ...(this.popup?.cols || [])].flat().flatMap((w) => [w, ...(w.items || [])]).flatMap((w) => [
      w.entity, w.temp_entity, w.light_entity, w.power_entity, w.weather_entity, w.badge_entity, w.angle_entity, w.map_entity, w.floor_entity,
      w.visible?.entity, ...(w.entities || []), ...(w.rooms || []), ...(w.rules || []).map((r) => r.entity),
    ]);
    return ids.filter(Boolean).map((id) => this._hass.states[id]);
  }

  /* Home Assistant pousse ses états en continu : on ne redessine que si la page affichée change. */
  livePreview() {
    if (this.tab !== "dash" || !this.info || this.drag?.moved) return;
    const now = this.entityStates();
    if (now.length !== this._seen?.length || now.some((s, i) => s !== this._seen[i])) this.renderPreview();
  }

  /* ---------- glisser-déposer ---------- */
  onDown(event) {
    this._swallow = false;
    this.drag = null;
    if (this.tab !== "dash" || event.button > 0) return;
    const path = event.composedPath().filter((n) => n.dataset);
    if (path.some((n) => n.dataset.goto !== undefined || n.dataset.gopopup !== undefined)) return;
    const tab = path.find((n) => n.dataset.page !== undefined);
    if (tab) { this.drag = { page: Number(tab.dataset.page), x: event.clientX, y: event.clientY }; return; }
    const add = path.find((n) => n.dataset.add)?.dataset.add;
    const id = path.find((n) => n.classList?.contains("it"))?.dataset.id;
    if (!add && !id) return;
    if (id) event.preventDefault();
    this.drag = { add, id, x: event.clientX, y: event.clientY };
  }

  onMove(event) {
    const drag = this.drag;
    if (!drag || (!drag.moved && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 6)) return;
    drag.moved = true;
    drag.to = null;
    this.clearMarks();
    if (drag.page !== undefined) {
      const over = this.shadowRoot.elementFromPoint(event.clientX, event.clientY)?.closest("[data-page]");
      if (over) { over.classList.add("zone-on"); drag.to = Number(over.dataset.page); }
      return;
    }
    let zone = this.shadowRoot.elementFromPoint(event.clientX, event.clientY)?.closest(".screen [data-zone], .screen .col");
    if (zone?.classList.contains("col")) zone = zone.querySelector("[data-zone]");
    const isGroup = drag.add === "group" || (drag.id && this.find(drag.id)?.w.type === "group");
    while (zone && isGroup && !/^c\d$/.test(zone.dataset.zone)) zone = zone.parentElement.closest("[data-zone]");
    if (!zone || zone.dataset.zone === drag.id) return;
    const kids = [...zone.children].filter((e) => e.classList.contains("it") && e.dataset.id !== drag.id);
    let i = kids.findIndex((e) => {
      const r = e.getBoundingClientRect();
      return event.clientY < r.top || (event.clientY < r.bottom && event.clientX < r.left + r.width / 2);
    });
    if (i < 0) i = kids.length;
    zone.classList.add("zone-on");
    kids[i]?.classList.add("insb");
    drag.to = { zone: zone.dataset.zone, before: kids[i]?.dataset.id };
  }

  clearMarks() {
    this.shadowRoot.querySelectorAll(".insb,.zone-on").forEach((e) => e.classList.remove("insb", "zone-on"));
  }

  onUp() {
    const drag = this.drag;
    this.drag = null;
    if (!drag) return;
    this.clearMarks();
    if (drag.page !== undefined) {
      if (!drag.moved) return;
      this._swallow = true;
      if (drag.to !== null) this.movePage(drag.page, drag.to);
      return;
    }
    if (!drag.moved) {
      // simple toucher sur un widget de l'aperçu : on le sélectionne
      if (drag.id) { this._swallow = true; if (this.sel !== drag.id) { this.ruleOpen = -1; this.palette = null; } this.sel = drag.id; this._tag = null; this.render(); }
      return;
    }
    this._swallow = true;
    const { to } = drag;
    if (!to) return this.renderPreview();
    this.snap();
    let moved;
    if (drag.add) moved = this.newWidget(drag.add);
    else {
      const found = this.find(drag.id);
      [moved] = found.list.splice(found.i, 1);
    }
    const list = this.listOf(to.zone);
    const at = list.findIndex((w) => w.id === to.before);
    list.splice(at < 0 ? list.length : at, 0, moved);
    this.sel = moved.id;
    this.changed();
  }

  listOf(zone) {
    return /^c\d$/.test(zone) ? this.page.cols[Number(zone[1])] : this.find(zone).w.items;
  }

  newWidget(type) {
    return { id: uid("w"), type, span: 12, ...clone(TYPES[type].add || {}) };
  }

  /* ---------- actions ---------- */
  onInput(event) {
    const el = event.composedPath()[0];
    if (el.dataset.search !== undefined) return this.searchIcons(el.value);
    if (el.dataset.list) {
      if (this.list?.input !== el) this.openList(el);
      return this.filterList(el.value);
    }
    if (el.dataset.k && (el.type === "range" || el.type === "color")) {
      // sans reconstruire le panneau : le curseur garde le geste en cours
      this.snap(el.dataset.k);
      this.setField(el.dataset.k, el.value);
      const title = el.type === "range" && el.parentElement.querySelector("span");
      if (title) title.textContent = title.textContent.replace(/: [^:]*$/, `: ${el.value}`);
      return this.renderPreview();
    }
    if (!el.dataset.live) return;
    const [scope, key] = el.dataset.live.split(".");
    this.snap(el.dataset.live);
    const target = scope === "page" ? this.page : (this.profile.style ||= {});
    let value = Number(el.value);
    if (key === "maxWidth" && value >= 1000) value = 0;
    target[key] = value;
    if (el.nextElementSibling?.tagName === "OUTPUT") el.nextElementSibling.textContent = value ? `${value} px` : "sans limite";
    this.renderPreview();
  }

  setColumns(page, n) {
    const cols = page.cols;
    while (cols.length < n) cols.push([]);
    while (cols.length > n) { const last = cols.pop(); cols[cols.length - 1].push(...last); }
    if (page.widths) page.widths = cols.map((_, i) => page.widths[i] || 1);
  }

  async onClick(event) {
    if (this._swallow) { this._swallow = false; return; }
    const path = event.composedPath().filter((n) => n.dataset);
    const goto = path.find((n) => n.dataset.goto !== undefined);
    if (goto) { this.pageIndex = Number(goto.dataset.goto); this.popupId = null; this.sel = null; return this.render(); }
    const open = path.find((n) => n.dataset.gopopup !== undefined);
    if (open) { this.popupId = open.dataset.gopopup; this.sel = null; return this.render(); }
    if (this.picker && path.some((n) => n === this.picker.box)) {
      const button = path.find((n) => n instanceof HTMLButtonElement);
      if (button?.dataset.pick) {
        this.snap();
        this.iconTarget(this.picker.target).icon = button.dataset.pick;
        this.closeIcons();
        return this.changed();
      }
      // « Fermer », ou un clic à côté de la fenêtre
      if (button || event.composedPath()[0] === this.picker.box) this.closeIcons();
      return;
    }
    const el = path.find((n) => n instanceof HTMLButtonElement);
    if (!el) {
      // toucher le fond de l'aperçu revient aux réglages de la page
      if (this.sel && path.some((n) => n.classList?.contains("screen"))) { this.sel = null; this.render(); }
      return;
    }
    if (el.disabled) return;
    const { tab, page, act, add, cols, align, side, color, drop, noimage, popup, itab, part, palette, rule, rdrop, rmove, rdel } = el.dataset;
    if (part) { this.stylePart = part; this.palette = null; return this.render(); }
    if (palette) { this.palette = this.palette === palette ? null : palette; return this.render(); }
    if (rule) { this.ruleOpen = this.ruleOpen === Number(rule) ? -1 : Number(rule); this.palette = null; return this.render(); }
    if (rdrop || rmove || rdel) {
      const w = this.find(this.sel).w;
      this.snap();
      if (rdrop) {
        const [i, key] = rdrop.split(":");
        delete w.rules[i][key];
      } else if (rmove) {
        const [i, step] = rmove.split(":").map(Number);
        [w.rules[i], w.rules[i + step]] = [w.rules[i + step], w.rules[i]];
        this.ruleOpen = i + step;
      } else {
        w.rules.splice(Number(rdel), 1);
        if (!w.rules.length) delete w.rules;
        this.ruleOpen = -1;
      }
      this._tag = null;
      this.palette = null;
      return this.changed();
    }
    if (tab) { this.tab = tab; this.armed = null; return this.load(); }
    if (page) { this.pageIndex = Number(page); this.popupId = null; this.sel = null; return this.render(); }
    if (popup) { this.popupId = popup; this.sel = null; this.side = "page"; return this.render(); }
    if (itab) { this.itab = itab; this.palette = null; return this.render(); }
    if (side) { this.side = side; return this.render(); }
    if (add) {
      // clic sans glisser : après le widget choisi, sinon dans la colonne la moins remplie
      this.snap();
      const w = this.newWidget(add);
      const current = this.sel && this.find(this.sel);
      if (current?.w.type === "group" && add !== "group") current.w.items.push(w);
      else {
        const columns = this.page.cols;
        (current ? columns[current.c] : columns.reduce((a, c) => (c.length < a.length ? c : a))).push(w);
      }
      this.sel = w.id;
      return this.changed();
    }
    if (cols) { this.snap(); this.setColumns(this.page, Number(cols)); return this.changed(); }
    if (align) { this.snap(); this.page.align = align; return this.changed(); }
    const { openicons, noicon, mmove, mdel, mclear, pmove } = el.dataset;
    if (openicons) return this.openIcons(openicons);
    if (noicon) { this.snap(); delete this.iconTarget(noicon).icon; return this.changed(); }
    if (pmove) {
      const [from, step] = pmove.split(":").map(Number);
      return this.movePage(from, from + step);
    }
    if (mmove || mdel || mclear) {
      const list = this.find(this.sel).w.members;
      if (mmove) {
        const [i, step] = mmove.split(":").map(Number);
        if (!list[i + step]) return;
        this.snap();
        [list[i], list[i + step]] = [list[i + step], list[i]];
      } else if (mdel) { this.snap(); list.splice(Number(mdel), 1); }
      else { this.snap(); delete list[Number(mclear)].color; }
      return this.changed();
    }
    if (color !== undefined) {
      this.snap();
      const [path_, value] = color.split(":");
      const [scope, key] = path_.split(".");
      const target = scope === "w" ? this.find(this.sel).w : scope[0] === "r" ? this.find(this.sel).w.rules[Number(scope.slice(1))] : (this.profile.style ||= {});
      this.palette = null;
      this._tag = null;
      if (value) target[key] = value;
      else delete target[key];
      return this.changed();
    }
    if (drop) {
      this.snap();
      const [key, index] = drop.split(":");
      this.find(this.sel).w[key].splice(Number(index), 1);
      return this.changed();
    }
    if (noimage) {
      this.snap();
      delete (noimage === "w" ? this.find(this.sel).w : this.profile.style).image;
      return this.changed();
    }
    if (!act) return;
    const device = el.closest("[data-device]")?.dataset.device;
    const confirmKey = { revoke: device, "del-profile": "profile", "del-page": "page", "del-popup": "popup" }[act];
    if (confirmKey && this.armed !== confirmKey) { this.armed = confirmKey; return this.render(); }
    this.armed = null;
    const found = this.sel && this.find(this.sel);
    const swap = (d) => {
      const j = found.i + d;
      if (!found.list[j]) return;
      this.snap();
      [found.list[found.i], found.list[j]] = [found.list[j], found.list[found.i]];
      this.changed();
    };
    const shift = (d) => {
      const target = this.page.cols[found.c + d];
      if (!target) return;
      this.snap();
      target.push(...found.list.splice(found.i, 1));
      this.changed();
    };
    const unsaved = () => {
      if (!this.dirty) return false;
      this.error = "Enregistre ou annule d'abord tes modifications.";
      this.render();
      return true;
    };
    switch (act) {
      case "add-rule": {
        this.snap();
        const rules = (found.w.rules ||= []);
        rules.push({ op: "eq", value: "on" });
        this.ruleOpen = rules.length - 1;
        return this.changed();
      }
      case "pair": this.code = (await this.attempt(this.call("pair_start"))).code; return this.render();
      case "revoke": await this.attempt(this.call("device_remove", { device_id: device })); return this.load();
      case "pin": {
        const pin = this.shadowRoot.getElementById("pin").value;
        if (!/^\d{4,8}$/.test(pin)) { this.error = "Le code doit faire 4 à 8 chiffres."; return this.render(); }
        await this.attempt(this.call("settings_save", { pin })); return this.load();
      }
      case "pin-clear": await this.attempt(this.call("settings_save", { pin: "" })); return this.load();
      case "ca": await this.attempt(this.call("settings_save", { ca: this.shadowRoot.getElementById("ca").value })); return this.load();
      case "save": return this.saveProfile(this.profile);
      case "undo": return this.undo();
      case "cancel": this.openProfile(JSON.parse(this.saved)); return this.load();
      case "close": this.sel = null; return this.render();
      case "dup": {
        this.snap();
        const copy = freshIds(clone(found.w));
        found.list.splice(found.i + 1, 0, copy);
        this.sel = copy.id; return this.changed();
      }
      case "new-profile": {
        if (unsaved()) return;
        const names = new Set(this.info.profiles.map((x) => x.name));
        let n = 2;
        while (names.has(`Profil ${n}`)) n++;
        this.side = "style";
        return this.saveProfile({ id: uid("p"), name: `Profil ${n}`, style: { accent: "#2196f3", card: 45, radius: 20 }, pages: [newPage("Accueil", "home")] });
      }
      case "dup-profile": {
        if (unsaved()) return;
        const copy = { ...clone(this.profile), id: uid("p"), name: `${this.profile.name} (copie)` };
        [...copy.pages, ...(copy.popups || [])].forEach((g) => g.cols.flat().forEach(freshIds));
        this.side = "style";
        return this.saveProfile(copy);
      }
      case "del-profile":
        await this.attempt(this.call("profile_delete", { profile_id: this.profile.id }));
        this.profile = null; this.sel = null; return this.load();
      case "add-page":
        this.snap();
        this.profile.pages.push(newPage("Nouvelle page", "star"));
        this.pageIndex = this.profile.pages.length - 1; this.popupId = null; this.sel = null; this.side = "page"; return this.changed();
      case "add-popup": {
        this.snap();
        const popups = (this.profile.popups ||= []);
        popups.push(newPopup(`Popup ${popups.length + 1}`));
        this.popupId = popups.at(-1).id; this.sel = null; this.side = "page"; return this.changed();
      }
      case "del-popup": {
        this.snap();
        const gone = this.popupId;
        this.profile.popups = this.profile.popups.filter((p) => p.id !== gone);
        widgetsOf(this.profile).forEach((w) => GESTURES.forEach(([g]) => { if (w[`${g}_action`]?.popup === gone) delete w[`${g}_action`]; }));
        this.popupId = null; this.sel = null; return this.changed();
      }
      case "del-page": {
        this.snap();
        const [gone] = this.profile.pages.splice(this.pageIndex, 1);
        widgetsOf(this.profile).forEach((w) => GESTURES.forEach(([g]) => { if (w[`${g}_action`]?.page === gone.id) delete w[`${g}_action`]; }));
        this.pageIndex = 0; this.sel = null; return this.changed();
      }
      case "cols-all":
        this.snap();
        for (const other of this.profile.pages) {
          this.setColumns(other, this.page.cols.length);
          if (this.page.widths) other.widths = [...this.page.widths];
          else delete other.widths;
          other.maxWidth = this.page.maxWidth ?? 600;
          other.align = this.page.align || "center";
        }
        return this.changed();
      case "theme-reset":
        this.snap();
        [...APPEARANCE, ...ELEMENTS].forEach(([key]) => { if (!(found.w.type === "banner" && key === "text_color")) delete found.w[key]; });
        return this.changed();
      case "up": return swap(-1);
      case "down": return swap(1);
      case "left": return shift(-1);
      case "right": return shift(1);
      case "del": this.snap(); found.list.splice(found.i, 1); this.sel = null; return this.changed();
    }
  }

  /** Écrit la valeur d'un champ de l'éditeur dans le widget, la page ou le profil. */
  setField(path, raw) {
    const [scope, ...rest] = path.split(".");
    const value = raw.trim();
    if (/^r\d+$/.test(scope)) {
      const rule = this.find(this.sel).w.rules[Number(scope.slice(1))];
      const [key] = rest;
      // un changement vidé reste à l'écran ; seule l'entité redevient celle du widget
      if (value === "" && key === "entity") delete rule[key];
      else rule[key] = value;
      return;
    }
    if (scope === "w") {
      const w = this.find(this.sel).w;
      const [key, sub] = rest;
      if (key === "member") {
        const member = w.members[Number(sub)];
        if (value) member[rest[2]] = value;
        else delete member[rest[2]];
      } else if (key === "_page") {
        if (value) w.tap_action = { action: "navigate", page: value };
        else delete w.tap_action;
      } else if (key === "visible") {
        const rule = (w.visible ||= {});
        rule[sub] = sub === "invert" ? value === "1" : value;
        if (!rule.entity) delete w.visible;
      } else if (key.endsWith("_action")) {
        if (sub === "action") {
          if (!value) delete w[key];
          else {
            const first = this.profile.popups?.[0];
            w[key] = { action: value, ...(value === "navigate" ? { page: this.profile.pages[0].id } : {}), ...(value === "popup" && first ? { popup: first.id } : {}) };
          }
        } else if (sub === "data") {
          if (!value) delete w[key].data;
          else {
            const data = JSON.parse(value);
            if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("un objet est attendu");
            w[key].data = data;
          }
        } else if (value) w[key][sub] = value;
        else delete w[key][sub];
      } else {
        const elements = ELEMENTS.map(([k, l]) => [k, l, "color"]);
        const def = [...(TYPES[w.type].f || []), ...APPEARANCE, ...elements].find((f) => f[0] === key);
        const kind = def?.[2];
        if (kind === "bool") w[key] = value === "1";
        else if (kind === "number" || kind === "int" || kind === "range" || key === "span") {
          if (value === "") delete w[key];
          else w[key] = Math.round(Number(value));
          if ((kind === "int" || kind === "range") && w[key] !== undefined) w[key] = Math.max(def[3][0], Math.min(def[3][1], w[key]));
        } else if (value === "" && (key === "entity" || kind === "entity" || kind === "color" || key === "topic")) delete w[key];
        else w[key] = key === "icon" ? value.replace(/^mdi:/, "") : value;
      }
      return;
    }
    const [key, sub] = rest;
    if (scope === "popup") {
      const popup = this.page;
      if (key === "trigger") {
        const trigger = (popup.trigger ||= {});
        if (value) trigger[sub] = value;
        else delete trigger[sub];
        if (!trigger.entity) delete popup.trigger;
      } else if (["dim", "wake", "dock"].includes(key)) popup[key] = value === "1";
      else if (key === "timeout") popup.timeout = Number(value);
      else popup[key] = value;
      return;
    }
    if (scope === "style" && key === "bg" && value === "halo" && !this.profile.style?.halo_base)
      Object.assign((this.profile.style ||= {}), haloFrom(this.profile.style?.bg || "aubergine"));
    const target = { profile: this.profile, style: (this.profile.style ||= {}), page: this.page }[scope];
    target[key] = key === "nav" && scope === "page" ? value === "1" : key === "icon" ? value.replace(/^mdi:/, "") : value;
  }

  async onChange(event) {
    const el = event.composedPath()[0];
    const { dev, nav, k, push, image, radd } = el.dataset;
    const value = el.value;
    if (el.dataset.pack !== undefined) return this.searchIcons(this.picker.box.querySelector("[data-search]").value);
    if (radd !== undefined) {
      if (!value) return;
      this.snap();
      this.find(this.sel).w.rules[Number(radd)][value] = RULE_CHANGES.find(([key]) => key === value)[3];
      el.blur();
      return this.changed();
    }
    // saisie incomplète dans un champ d'entité : on revient à la valeur précédente
    if (el.dataset.entity !== undefined && value && !this._hass.states[value]) return this.render();
    if (dev) {
      const device_id = el.closest("[data-device]").dataset.device;
      await this.attempt(this.call("device_update", { device_id, [dev]: value }));
      el.blur();
      return this.load();
    }
    if (el.dataset.halofrom !== undefined) {
      if (!value) return;
      this.snap();
      Object.assign((this.profile.style ||= {}), haloFrom(value));
      el.blur();
      return this.changed();
    }
    if (el.dataset.orientation !== undefined) {
      this.snap("orientation");
      (this.profile.style ||= {}).orientation = value;
      el.blur();
      return this.render();
    }
    if (nav === "device") {
      this.device = value;
      try { localStorage.setItem("tabula-device", value); } catch { /* stockage refusé */ }
      return this.render();
    }
    if (nav === "profile") {
      if (this.dirty) { this.error = "Enregistre ou annule d'abord tes modifications."; return this.render(); }
      this.openProfile(this.info.profiles.find((p) => p.id === value));
      return this.render();
    }
    if (image) {
      const sel = this.sel;
      return this.upload(el.files[0], (id) => {
        this.snap();
        if (image === "w") this.find(sel).w.image = id;
        else (this.profile.style ||= {}).image = id;
        this.changed();
      });
    }
    if (el.dataset.dock !== undefined) {
      this.snap();
      this.profile.pages[Number(el.dataset.dock)].nav = el.checked;
      return this.changed();
    }
    if (el.dataset.addmember !== undefined) {
      if (!this._hass.states[value]) return;
      const w = this.find(this.sel).w;
      if (w.members?.some((m) => m.entity === value)) return;
      this.snap();
      w.members = [...(w.members || []), { entity: value }];
      return this.changed();
    }
    if (push) {
      if (!this._hass.states[value]) return;
      this.snap();
      const w = this.find(this.sel).w;
      w[push] = [...(w[push] || []), value];
      return this.changed();
    }
    if (el.dataset.width !== undefined) {
      this.snap();
      const widths = this.page.cols.map((_, i) => this.page.widths?.[i] || 1);
      widths[Number(el.dataset.width)] = Number(value);
      this.page.widths = widths;
      return this.changed();
    }
    if (!k) return;
    this.snap(el.type === "range" || el.type === "color" ? k : undefined);
    try {
      this.setField(k, value);
    } catch (err) {
      this.history.pop();
      this.error = `Valeur refusée : ${err.message}`;
      return this.render();
    }
    this._tag = null;
    this.changed();
  }
}

const STYLE = `
:host{display:block;min-height:100vh;background:var(--primary-background-color);color:var(--primary-text-color);font:14px/1.4 var(--paper-font-body1_-_font-family,Roboto,sans-serif)}
header{display:flex;flex-wrap:wrap;align-items:center;gap:12px;padding:8px 16px;background:var(--card-background-color);border-bottom:1px solid var(--divider-color)}
h1{font-size:20px;margin:0;font-weight:500}h2{font-size:16px;margin:0 0 8px}h3{font-size:12px;margin:8px 0 4px;color:var(--secondary-text-color);font-weight:600}
nav{display:flex;gap:4px}
main{padding:16px;display:flex;flex-direction:column;gap:12px;max-width:1300px;margin:0 auto}
.card{background:var(--card-background-color);border:1px solid var(--divider-color);border-radius:12px;padding:14px}
button,input,select,textarea{font:inherit;color:var(--primary-text-color);background:var(--card-background-color);border:1px solid var(--divider-color);border-radius:8px;padding:7px 10px}
button{cursor:pointer}button:disabled{opacity:.4;cursor:default}
button.on,button.primary{background:var(--primary-color);border-color:var(--primary-color);color:var(--text-primary-color,#fff)}
input[type=color]{padding:2px;width:40px;height:32px}input[type=range]{padding:0}input[type=file]{max-width:100%;padding:5px}
textarea{display:block;width:100%;box-sizing:border-box;margin-bottom:8px;font-family:monospace;font-size:12px}
.bar{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;--mdc-icon-size:18px}
.grow{flex:1}
label,.field{display:flex;flex-direction:column;gap:3px}label>span,.field>span{font-size:12px;color:var(--secondary-text-color)}
.muted{color:var(--secondary-text-color)}
.error{margin:12px 16px 0;padding:10px 14px;border-radius:8px;border:1px solid var(--error-color);color:var(--error-color)}
.code{font-size:40px;font-weight:600;letter-spacing:4px;font-variant-numeric:tabular-nums;margin:8px 0}
code{word-break:break-all}
.device{display:flex;flex-wrap:wrap;gap:10px;align-items:center;padding:8px 0;border-top:1px solid var(--divider-color)}
.dot{width:10px;height:10px;border-radius:50%;background:var(--disabled-text-color,#999)}.dot.ok{background:var(--success-color,#4caf50)}
.pages{display:flex;flex-wrap:wrap;gap:4px;align-items:center;--mdc-icon-size:18px}
main.dash{max-width:none}
.editor{display:grid;grid-template-columns:180px minmax(0,1fr) 310px;gap:12px;align-items:start}
.editor aside{display:flex;flex-direction:column;gap:10px;max-height:calc(100vh - 210px);overflow:auto}
.editor aside>*{flex:none}
.editor .palette{gap:2px}
.palette h3:first-child{margin-top:0}
.palette>div{display:grid;grid-template-columns:1fr 1fr;gap:6px}
.palette button{display:flex;flex-direction:column;align-items:center;gap:4px;padding:8px 2px;font-size:11.5px;line-height:1.2;touch-action:none;user-select:none;cursor:grab}
.center{min-width:0}
.tools{margin-bottom:8px;align-items:center}
.set{display:flex;gap:4px;align-items:center}
.tools .inline{flex-direction:row;align-items:center;gap:6px}
.tools output{min-width:76px}
#stage{position:relative;overflow:hidden}
#device{position:absolute;top:0;left:0;transform-origin:0 0;background:#050506;border-radius:36px;padding:22px}
#device .screen{border-radius:8px}
.picker{position:fixed;inset:0;z-index:20;background:#0008;display:flex;align-items:center;justify-content:center;padding:16px}
.sheet{width:min(760px,100%);height:min(620px,100%);display:flex;flex-direction:column;gap:8px;box-sizing:border-box}
.sheet input{flex:1}.sheet p{margin:0}
.icons{flex:1;overflow:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));grid-auto-rows:max-content;gap:4px;--mdc-icon-size:28px}
.icons button{display:flex;flex-direction:column;align-items:center;gap:4px;padding:8px 2px;min-width:0}
.icons small{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:10px;color:var(--secondary-text-color)}
.iconfield{display:flex;gap:6px;--mdc-icon-size:20px}.iconfield button:first-child{flex:1;display:flex;gap:8px;align-items:center}
.pages button{touch-action:none;user-select:none}.pages button.zone-on{outline:2px dashed var(--primary-color)}
.pages .sep{margin-left:14px;font-size:12px;color:var(--secondary-text-color)}
.itabs{display:flex;border-bottom:1px solid var(--divider-color)}
.itabs button{flex:1;border:0;border-radius:0;background:none;padding:7px 2px;font-size:12.5px;border-bottom:2px solid transparent;color:var(--secondary-text-color)}
.itabs button.on{background:none;color:var(--primary-text-color);border-bottom-color:var(--primary-color)}
.itabs i{display:inline-block;width:6px;height:6px;margin-left:3px;border-radius:50%;background:var(--primary-color);vertical-align:top}
.inspector textarea{margin:0;resize:vertical}
.pagerow span{--mdc-icon-size:18px;display:flex;gap:6px;align-items:center}.pagerow span.cur{font-weight:600}
.inspector h2{margin:0;display:flex;gap:8px;align-items:center}
.inspector p{margin:0}
details{border:1px solid var(--divider-color);border-radius:8px;padding:8px}
summary{cursor:pointer}
details>label,.sub{margin-top:8px}
.inspector>.sub{margin-top:-4px}
.sub{display:flex;flex-direction:column;gap:8px;padding-left:10px;border-left:2px solid var(--divider-color)}
.row{display:flex;align-items:center;gap:6px}.row span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.row button{padding:3px;--mdc-icon-size:16px}
.swatches{display:flex;flex-wrap:wrap;gap:5px;align-items:center}
.swatch{width:26px;height:26px;padding:0;border-radius:50%}
.swatch.on{outline:2px solid var(--primary-text-color);outline-offset:1px}
.thumb{width:100%;max-height:110px;object-fit:cover;border-radius:8px}
.moves{display:flex;gap:6px;flex-wrap:wrap;--mdc-icon-size:18px}
.colorrow{display:flex;align-items:center;gap:8px}.colorrow span{flex:1;font-size:12px;color:var(--secondary-text-color)}
.swatch.unset{background:linear-gradient(135deg,transparent 46%,var(--error-color,#f44336) 46% 54%,transparent 54%)}
.parts{display:flex;flex-wrap:wrap;gap:4px}.parts button{padding:4px 10px;border-radius:99px;font-size:12.5px}
.rule{border:1px solid var(--divider-color);border-radius:8px;padding:6px;display:flex;flex-direction:column;gap:8px}
.rule.open{border-color:var(--primary-color)}
.rulehead{display:flex;gap:6px;border:0;background:none;padding:2px;text-align:left}.rulehead span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rulehead em{font-size:11px;font-style:normal;color:var(--success-color,#4caf50)}
.when{display:grid;grid-template-columns:1fr 1fr;gap:6px}.when input,.when select{width:100%;box-sizing:border-box;min-width:0}
.change{display:flex;gap:6px;align-items:flex-start}.change>:first-child{flex:1;min-width:0}.change>button{border:0;background:none;padding:2px;--mdc-icon-size:16px}
.change>label>input,.change>label>select{width:100%;box-sizing:border-box}
.drop{position:fixed;z-index:30;overflow:auto;background:var(--card-background-color);border:1px solid var(--divider-color);border-radius:8px;box-shadow:0 8px 24px #0006}
.drop .opt{padding:6px 10px;cursor:pointer}.drop .opt:hover,.drop .opt.at{background:var(--secondary-background-color,#8883)}
.drop .opt b{display:block;font-weight:500}.drop .opt small{display:block;font-size:11px;color:var(--secondary-text-color);word-break:break-all}
.drop p{margin:0;padding:8px 10px;color:var(--secondary-text-color);font-size:12px}
@media (max-width:1100px){.editor{grid-template-columns:minmax(0,1fr)}.editor aside{max-height:none}.palette>div{grid-template-columns:repeat(auto-fill,minmax(90px,1fr))}}
`;

customElements.define("tabula-panel", TabulaPanel);
