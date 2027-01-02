/* Biketrails card: bike routes from OpenStreetMap, with full screen and GPS follow. No dependencies. */
(() => {
const TAG = "biketrails-card";
const KARTVERKET = "https://cache.kartverket.no/v1/wmts/1.0.0/topo/default/webmercator/{z}/{y}/{x}.png";
const OSM = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const LANG_KEY = "biketrails-card-language";
const KIND_KEY = "biketrails-card-kind";
const LENGTH_KEY = "biketrails-card-length";
const TRIP_KEY = "biketrails-card-follow";
const TRIP_ROUTE_KEY = "biketrails-card-follow-route";
const RESUME_MS = 30 * 60000;
const STALE_MS = 30000;
const COLOURS = { road: "#e8590c", unknown: "#8e24aa", levels: ["#2e9d3a", "#1e88e5", "#d32f2f", "#111111"] };
// Rough outline [lat, lon]: follows the land border, generous out at sea.
const NORWAY = [
  [57.7, 6.5], [58.7, 10.3], [59.05, 10.95], [59.1, 11.45], [58.9, 11.65], [59.25, 11.8], [59.85, 11.9],
  [60.05, 12.5], [60.5, 12.6], [61.05, 12.75], [61.35, 12.85], [61.6, 12.55], [61.75, 12.2], [62.6, 12.05],
  [63.05, 12.0], [63.35, 12.1], [63.6, 12.6], [64.0, 12.9], [64.05, 13.95], [64.6, 14.15], [65.1, 14.3],
  [65.7, 14.55], [66.15, 14.65], [66.55, 15.5], [67.2, 16.25], [67.95, 17.3], [68.15, 18.1], [68.4, 18.15],
  [68.55, 19.9], [69.05, 20.55], [69.3, 21.3], [68.9, 22.3], [68.65, 23.2], [68.75, 24.9], [69.3, 25.8],
  [69.9, 26.5], [70.05, 27.9], [69.65, 29.2], [69.05, 28.95], [69.35, 30.1], [69.8, 30.9], [70.4, 31.6],
  [71.4, 28], [71.4, 23], [70, 16], [67, 10], [63, 4], [59, 4],
];
const inNorway = (lat, lon) => NORWAY.reduce((inside, [aLat, aLon], i) => {
  const [bLat, bLon] = NORWAY[(i + 1) % NORWAY.length];
  return aLat > lat !== bLat > lat && lon < aLon + ((lat - aLat) / (bLat - aLat)) * (bLon - aLon) ? !inside : inside;
}, false);
const LENGTHS = { any: [0, Infinity], short: [0, 10], medium: [10, 30], long: [30, Infinity] };
const TEXT = {
  en: {
    title: "Bike trails", find: "Find a trail or place…", all: "All", road: "Road", mtb: "MTB",
    lengths: { any: "Any length", short: "Under 10 km", medium: "10–30 km", long: "Over 30 km" },
    zoomIn: "Zoom in", zoomOut: "Zoom out", showMine: "Trails near my location", myPosition: "My position",
    full: "Full screen", exit: "Close full screen", searchArea: "Search this area", zoomMore: "Zoom in to search",
    loading: "Loading trails…", retry: "Failed, try again", noHits: "No matches.", showArea: "show area",
    loadFailed: "Could not load trails", searchFailed: "Search failed", none: "No trails match here.",
    away: "km away", level: "MTB", levelUnknown: "difficulty unknown", website: "Website",
    addFav: "Add to favourites", removeFav: "Remove from favourites", favFailed: "Could not save favourite",
    follow: "▶ Follow", stop: "■ Stop", waiting: "Waiting for GPS…", speed: "km/h", ridden: "ridden",
    onRoute: "On route", offRoute: "Off route", toRoute: "To route", accuracy: "GPS ±",
    resume: "▶ Resume", interrupted: "Interrupted ride", elapsed: "time", following: "Following", weakGps: "Weak GPS",
    stale: (age) => `No new position for ${age}`, denied: "Location is blocked. Allow it for Home Assistant in the phone settings.",
    awake: "Screen stays on", sleeps: "Keep the screen on yourself: following stops when it turns off",
    fallback: (name) => `Live GPS is not available here. Showing ${name}, which updates less often.`,
    noGps: "No position available. Allow location for the app and use an https address.",
    route: "route", path: "path", legend: ["Road / touring", "MTB 0", "MTB 1", "MTB 2", "MTB 3+", "MTB ?"],
  },
  no: {
    title: "Sykkelstier", find: "Finn sti eller sted…", all: "Alle", road: "Vei", mtb: "Terreng",
    lengths: { any: "Alle lengder", short: "Under 10 km", medium: "10–30 km", long: "Over 30 km" },
    zoomIn: "Zoom inn", zoomOut: "Zoom ut", showMine: "Stier nær meg", myPosition: "Min posisjon",
    full: "Fullskjerm", exit: "Lukk fullskjerm", searchArea: "Søk i dette området", zoomMore: "Zoom inn for å søke",
    loading: "Henter stier…", retry: "Feilet, prøv igjen", noHits: "Ingen treff.", showArea: "vis området",
    loadFailed: "Kunne ikke hente stier", searchFailed: "Søket feilet", none: "Ingen stier passer her.",
    away: "km unna", level: "Terreng", levelUnknown: "ukjent vanskelighetsgrad", website: "Nettside",
    addFav: "Legg til i favoritter", removeFav: "Fjern fra favoritter", favFailed: "Kunne ikke lagre favoritt",
    follow: "▶ Følg", stop: "■ Stopp", waiting: "Venter på GPS…", speed: "km/t", ridden: "syklet",
    onRoute: "På ruta", offRoute: "Utenfor ruta", toRoute: "Til ruta", accuracy: "GPS ±",
    resume: "▶ Fortsett", interrupted: "Avbrutt tur", elapsed: "tid", following: "Følger", weakGps: "Svakt GPS-signal",
    stale: (age) => `Ingen ny posisjon på ${age}`, denied: "Posisjon er blokkert. Tillat det for Home Assistant i telefonens innstillinger.",
    awake: "Skjermen holdes på", sleeps: "Hold skjermen på selv: sporingen stopper når den slukkes",
    fallback: (name) => `Direkte GPS er ikke tilgjengelig. Viser ${name}, som oppdateres sjeldnere.`,
    noGps: "Ingen posisjon. Gi appen tilgang til posisjon og bruk en https-adresse.",
    route: "rute", path: "sti", legend: ["Vei / tur", "Terreng 0", "Terreng 1", "Terreng 2", "Terreng 3+", "Terreng ?"],
  },
};

const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
};
const load = (key, fallback) => { try { return localStorage.getItem(key) || fallback; } catch { return fallback; } };
const save = (key, value) => { try { localStorage.setItem(key, value); } catch { /* private mode */ } };
const colour = (r) => r.kind === "road" ? COLOURS.road
  : r.difficulty == null ? COLOURS.unknown : COLOURS.levels[Math.min(3, r.difficulty)];
// Web Mercator in 0..1 world units
const project = (lat, lon) => {
  const s = Math.sin((lat * Math.PI) / 180);
  return [(lon + 180) / 360, 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)];
};
const unproject = (x, y) => [(Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI, x * 360 - 180];
// Metres east and north of an origin; accurate enough within a few kilometres.
const offset = (from, lat, lon) => [(lon - from[1]) * 111320 * Math.cos((from[0] * Math.PI) / 180), (lat - from[0]) * 111320];
const metres = (a, b) => Math.hypot(...offset(a, ...b));
const distanceTo = (point, lines) => {
  let best = Infinity;
  for (const line of lines) {
    let a = offset(point, ...line[0]);
    for (let i = 1; i < line.length; i++) {
      const b = offset(point, ...line[i]);
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const t = Math.max(0, Math.min(1, -(a[0] * dx + a[1] * dy) / (dx * dx + dy * dy || 1)));
      best = Math.min(best, Math.hypot(a[0] + t * dx, a[1] + t * dy));
      a = b;
    }
  }
  return best;
};
const nice = (m) => (m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`);
const clock = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  const two = (n) => String(n).padStart(2, "0");
  return `${s >= 3600 ? `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}` : Math.floor(s / 60)}:${two(s % 60)}`;
};
// A ride the app closed or reloaded in the middle of, if it is recent enough to continue.
const savedTrip = () => {
  try {
    const trip = JSON.parse(localStorage.getItem(TRIP_KEY));
    return trip && Date.now() - trip.at < RESUME_MS ? trip : null;
  } catch { return null; }
};

const STYLE = `
  ha-card{overflow:hidden}
  .head{display:flex;gap:8px;align-items:center;padding:12px 16px}
  .title{flex:1;min-width:0;font-size:1.2em;font-weight:600}
  select,button,input{font:inherit;color:var(--primary-text-color);background:var(--card-background-color);
    border:1px solid var(--divider-color);border-radius:8px;padding:5px 10px}
  select,button{cursor:pointer}
  .pills{display:flex;gap:2px;padding:2px;border:1px solid var(--divider-color);border-radius:999px;flex:none}
  .pills button{border:0;border-radius:999px;background:transparent;padding:3px 12px;font-size:.85em;font-weight:600}
  .pills button[aria-pressed="true"]{background:var(--primary-color,#03a9f4);color:var(--text-primary-color,#fff)}
  .find{position:relative;padding:0 16px 8px}
  .find input{box-sizing:border-box;width:100%;padding:8px 12px}
  .hits{position:absolute;left:16px;right:16px;top:100%;z-index:3;max-height:300px;overflow:auto;
    background:var(--card-background-color);border:1px solid var(--divider-color);border-radius:8px;box-shadow:0 4px 12px #0006}
  .filters,.favs{display:flex;flex-wrap:wrap;gap:6px;padding:0 16px 10px;align-items:center}
  .favs button{border-radius:999px;font-size:.9em}
  .stage{display:flex;flex-direction:column;background:var(--card-background-color);color:var(--primary-text-color)}
  .stage.full{position:fixed;inset:0;z-index:9999;width:100%;height:100%;max-width:none;max-height:none;
    margin:0;padding:0;border:0;box-sizing:border-box}
  .map{position:relative;touch-action:none;cursor:grab;background:#e8eef0;overflow:hidden}
  .stage.full .map{flex:1;height:auto!important}
  canvas{position:absolute;inset:0;width:100%;height:100%}
  .tools{position:absolute;right:8px;top:8px;display:flex;flex-direction:column;gap:6px}
  .tools button{width:42px;height:42px;padding:0;background:#13222a;color:#fff;border:0;font-size:20px}
  .stage.full .tools{top:calc(8px + var(--safe-area-inset-top,env(safe-area-inset-top,0px)))}
  .here{position:absolute;left:50%;top:8px;transform:translateX(-50%);background:#13222a;color:#fff;border:0;white-space:nowrap}
  .stage.full .here{top:calc(8px + var(--safe-area-inset-top,env(safe-area-inset-top,0px)))}
  .credit{position:absolute;right:0;bottom:0;font-size:10px;padding:1px 4px;background:#fffc;color:#333}
  .bar{display:flex;gap:12px;align-items:center;padding:8px 16px}
  .stage.full .bar{padding-bottom:calc(8px + var(--safe-area-inset-bottom,env(safe-area-inset-bottom,0px)))}
  .bar>button{flex:none;font-weight:600;padding:10px 18px;border:0;background:var(--primary-color,#03a9f4);color:var(--text-primary-color,#fff)}
  .bar>.resume{background:transparent;color:var(--primary-text-color);border:1px solid var(--divider-color)}
  .status{flex:1;min-width:0}
  .stage.following .bar{flex-direction:column;align-items:stretch;gap:8px}
  .banner{padding:8px 12px;border-radius:8px;font-weight:700;font-size:1.15em;background:#1b5e20;color:#fff}
  .banner.off{background:#b71c1c}
  .banner.wait{background:#455a64}
  .stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;text-align:center;padding:6px 0}
  .stats b{display:block;font-size:1.6em}
  .legend{display:flex;flex-wrap:wrap;gap:4px 12px;padding:8px 16px;font-size:.8em}
  .legend i{display:inline-block;width:14px;height:4px;border-radius:2px;margin-right:4px;vertical-align:middle}
  .list{max-height:340px;overflow:auto}
  .row{display:flex;gap:10px;align-items:center;padding:8px 16px;border-top:1px solid var(--divider-color);cursor:pointer}
  .row.sel{background:var(--secondary-background-color)}
  .dot{width:12px;height:12px;border-radius:50%;flex:none}
  .name{flex:1;min-width:0}
  .sub{font-size:.8em;color:var(--secondary-text-color)}
  .msg{padding:16px}
  .star{border:0;background:transparent;font-size:22px;line-height:1;padding:4px;color:var(--secondary-text-color)}
  .star.on{color:#f5a800}
  [hidden]{display:none!important}
`;

class BiketrailsCard extends HTMLElement {
  setConfig(config) {
    this._config = { height: 420, show_list: true, ...config };
    this._entry = config.entry_id;
    this._favorites = this._favorites || [];
    this._tiles = this._tiles || new Map();
    if (this.shadowRoot) {
      this._stopFollow(true);
      this.shadowRoot.innerHTML = "";
      this._built = this._loaded = false;
      this._data = this._browse = this._selected = this._view = null;
    }
  }

  get _lang() {
    const wanted = load(LANG_KEY, "") || this._config.language || (/^(nb|nn|no)/.test(this._hass?.language) ? "no" : "en");
    return wanted === "no" ? "no" : "en";
  }

  get _t() { return TEXT[this._lang]; }

  set hass(hass) {
    this._hass = hass;
    if (!this._built) this._build();
    if (!this._loaded) this._load();
    else if (this._fallback) this._fromEntity();
  }

  getCardSize() { return 10; }
  static getStubConfig() { return {}; }

  connectedCallback() {
    this._wake = () => this._following && document.visibilityState === "visible" && this._keepAwake();
    document.addEventListener("visibilitychange", this._wake);
    this._escape = (e) => e.key === "Escape" && this._setFull(false);
    window.addEventListener("keydown", this._escape);
    // Trails change rarely; this only picks up a new centre when the followed person has moved.
    this._timer = setInterval(() => this._hass && !this._following && this._load(), 300000);
    if (this._map) this._observer?.observe(this._map);
    if (this._status) this._renderStatus();
  }

  disconnectedCallback() {
    document.removeEventListener("visibilitychange", this._wake);
    window.removeEventListener("keydown", this._escape);
    clearInterval(this._timer);
    this._observer?.disconnect();
    this._stopFollow(true);
    this._setFull(false);
  }

  _build() {
    this._built = true;
    const t = this._t;
    const root = this.shadowRoot || this.attachShadow({ mode: "open" });
    root.append(el("style", "", STYLE));
    const card = el("ha-card");

    const head = el("div", "head");
    this._title = el("div", "title", t.title);
    this._picker = el("select");
    this._picker.hidden = true;
    this._picker.addEventListener("change", () => {
      this._entry = this._picker.value;
      this._data = this._browse = this._selected = null;
      this._load();
    });
    head.append(this._title, this._picker, this._pills([["en", "EN"], ["no", "NO"]], this._lang, (code) => {
      save(LANG_KEY, code);
      this._rebuild();
    }));

    const find = el("div", "find");
    this._input = el("input");
    this._input.type = "search";
    this._input.placeholder = t.find;
    this._hits = el("div", "hits");
    this._hits.hidden = true;
    this._input.addEventListener("input", () => {
      clearTimeout(this._typing);
      this._typing = setTimeout(() => this._search(), 500);
    });
    this._input.addEventListener("keydown", (e) => { if (e.key === "Escape") this._hits.hidden = true; });
    find.append(this._input, this._hits);

    const filters = el("div", "filters");
    const length = el("select");
    for (const key of Object.keys(LENGTHS)) length.append(new Option(t.lengths[key], key));
    length.value = load(LENGTH_KEY, "any");
    length.addEventListener("change", () => { save(LENGTH_KEY, length.value); this._refresh(); });
    filters.append(this._pills([["all", t.all], ["road", t.road], ["mtb", t.mtb]], load(KIND_KEY, "all"), (kind) => {
      save(KIND_KEY, kind);
      this._refresh();
    }), length);
    this._favs = el("div", "favs");

    this._stage = el("div", "stage");
    this._map = el("div", "map");
    this._map.style.height = `${this._config.height}px`;
    this._canvas = el("canvas");
    const tools = el("div", "tools");
    const tool = (text, label, action) => {
      const button = el("button", "", text);
      button.title = label;
      button.setAttribute("aria-label", label);
      button.addEventListener("click", action);
      tools.append(button);
      return button;
    };
    this._fullBtn = tool("⛶", t.full, () => this._setFull(!this._isFull));
    tool("+", t.zoomIn, () => this._zoomBy(1));
    tool("−", t.zoomOut, () => this._zoomBy(-1));
    tool("◎", t.myPosition, () => this._locate());
    tool("⌂", t.showMine, () => this._home());
    this._hereBtn = el("button", "here", t.searchArea);
    this._hereBtn.hidden = true;
    this._hereBtn.addEventListener("click", () => this._searchHere());
    for (const node of [tools, this._hereBtn]) node.addEventListener("pointerdown", (e) => e.stopPropagation());
    this._credit = el("div", "credit");
    this._map.append(this._canvas, tools, this._hereBtn, this._credit);

    const bar = el("div", "bar");
    this._status = el("div", "status");
    this._followBtn = el("button", "", t.follow);
    this._followBtn.addEventListener("click", () => {
      if (!this._following) return this._startFollow();
      this._stopFollow();
      this._setFull(false);
    });
    this._resumeBtn = el("button", "resume", t.resume);
    this._resumeBtn.hidden = true;
    this._resumeBtn.addEventListener("click", () => this._startFollow(savedTrip()));
    bar.append(this._status, this._resumeBtn, this._followBtn);
    this._stage.append(this._map, bar);

    const legend = el("div", "legend");
    [COLOURS.road, ...COLOURS.levels, COLOURS.unknown].forEach((hex, i) => {
      const item = el("span");
      const swatch = el("i");
      swatch.style.background = hex;
      item.append(swatch, t.legend[i]);
      legend.append(item);
    });
    this._list = el("div", "list");
    this._list.hidden = !this._config.show_list;
    card.append(head, find, filters, this._favs, this._stage, legend, this._list);
    root.append(card);
    this._drag();
    this._observer = new ResizeObserver(() => (!this._view && this._shown ? this._fit() : this._draw()));
    this._observer.observe(this._map);
    this._renderStatus();
  }

  _rebuild() {
    this._stopFollow(true);
    this._setFull(false);
    this._observer?.disconnect();
    this.shadowRoot.innerHTML = "";
    this._build();
    this._setTitle();
    this._fillPicker();
    this._refresh();
    this._renderFavorites();
  }

  _pills(options, current, choose) {
    const group = el("div", "pills");
    const buttons = options.map(([value, label]) => {
      const button = el("button", "", label);
      button.setAttribute("aria-pressed", String(value === current));
      button.addEventListener("click", () => {
        buttons.forEach((b) => b.setAttribute("aria-pressed", String(b === button)));
        choose(value);
      });
      return button;
    });
    group.append(...buttons);
    return group;
  }

  _setTitle() {
    this._title.textContent = this._config.title || this._data?.title || this._t.title;
  }

  async _load() {
    this._loaded = true;
    try {
      const entries = await this._hass.callWS({ type: "biketrails/entries" });
      if (!entries.some((e) => e.entry_id === this._entry)) this._entry = entries[0]?.entry_id;
      this._entries = entries;
      this._fillPicker();
      const data = await this._hass.callWS({ type: "biketrails/data", entry_id: this._entry });
      const moved = !this._data || this._data.center.join() !== data.center.join();
      this._data = data;
      this._setTitle();
      if (moved && !this._browse && !this._selected) this._fit(); else this._draw();
      this._renderList();
      this._favorites = await this._hass.callWS({ type: "biketrails/favorites" });
      this._renderFavorites();
      this._renderList();
    } catch (err) {
      this._list.hidden = false;
      this._list.replaceChildren(el("div", "msg", `${this._t.loadFailed}: ${err.message || err.code}`));
    }
  }

  _fillPicker() {
    if (!this._entries || this._entries.length < 2 || this._config.entry_id) return;
    this._picker.hidden = false;
    this._picker.replaceChildren(...this._entries.map((e) => new Option(e.title, e.entry_id)));
    this._picker.value = this._entry;
  }

  get _shown() { return this._browse || this._data; }

  get _filtered() {
    const kind = load(KIND_KEY, "all");
    const [min, max] = LENGTHS[load(LENGTH_KEY, "any")] || LENGTHS.any;
    return (this._shown?.routes || []).filter(
      (r) => (kind === "all" || r.kind === kind) && r.length_km >= min && r.length_km < max);
  }

  _refresh() {
    this._renderList();
    this._renderStatus();
    this._draw();
  }

  _home() {
    this._browse = this._selected = null;
    this._hits.hidden = this._hereBtn.hidden = true;
    this._input.value = "";
    this._fit();
    this._refresh();
    this._renderFavorites();
  }

  async _search() {
    const query = this._input.value.trim();
    if (query.length < 2) { this._hits.hidden = true; return; }
    const row = (title, sub, dot, action) => {
      const node = el("div", "row");
      const mark = el("div", "dot");
      mark.style.background = dot;
      const name = el("div", "name");
      name.append(el("div", "", title), el("div", "sub", sub));
      node.append(mark, name);
      node.addEventListener("click", () => { this._hits.hidden = true; action(); });
      return node;
    };
    const lower = query.toLowerCase();
    const trails = (this._shown?.routes || []).filter((r) => r.name.toLowerCase().includes(lower)).slice(0, 8)
      .map((r) => row(r.name, this._describe(r), colour(r), () => this._select(r)));
    const show = (nodes) => {
      this._hits.replaceChildren(...(nodes.length ? nodes : [el("div", "msg", this._t.noHits)]));
      this._hits.hidden = false;
    };
    try {
      const places = await this._hass.callWS({ type: "biketrails/places", query });
      if (query !== this._input.value.trim()) return;
      show([...trails, ...places.map((p) => row(p.name, `${p.place} · ${this._t.showArea}`, "#666", () => {
        this._input.value = p.name;
        this._center(p.lat, p.lon, 12);
        this._loadArea({ min_lat: p.lat - 0.06, max_lat: p.lat + 0.06, min_lon: p.lon - 0.12, max_lon: p.lon + 0.12 });
      }))]);
    } catch (err) {
      show([...trails, el("div", "msg", `${this._t.searchFailed}: ${err.message || err.code}`)]);
    }
  }

  _searchHere() {
    const v = this._view;
    const world = 256 * 2 ** v.z;
    const dx = this._map.clientWidth / 2 / world, dy = this._map.clientHeight / 2 / world;
    const [north, west] = unproject(v.x - dx, v.y - dy);
    const [south, east] = unproject(v.x + dx, v.y + dy);
    this._loadArea({ min_lat: south, max_lat: north, min_lon: west, max_lon: east });
  }

  async _loadArea(box) {
    this._hereBtn.hidden = false;
    this._hereBtn.disabled = true;
    this._hereBtn.textContent = this._t.loading;
    try {
      this._browse = await this._hass.callWS({ type: "biketrails/area", entry_id: this._entry, ...box });
      this._selected = null;
      this._hereBtn.hidden = true;
      this._refresh();
    } catch (err) {
      this._hereBtn.textContent = this._t.retry;
      this._hereBtn.title = err.message || err.code;
    } finally {
      this._hereBtn.disabled = false;
    }
  }

  _moved() {
    this._hits.hidden = true;
    if (this._following) { this._free = true; return; }
    if (!this._view || this._view.z < 8) { this._hereBtn.hidden = true; return; }
    this._hereBtn.disabled = this._view.z < 10;
    this._hereBtn.textContent = this._view.z < 10 ? this._t.zoomMore : this._t.searchArea;
    this._hereBtn.hidden = false;
  }

  async _select(route) {
    this._selected = route;
    this._input.value = "";
    this._hereBtn.hidden = true;
    if (route.lines) this._fit(route);
    this._refresh();
    this._renderFavorites();
    this._map.scrollIntoView({ behavior: "smooth", block: "nearest" });
    try {
      const fine = await this._hass.callWS({
        type: "biketrails/route", entry_id: this._entry,
        route_id: route.id, name: route.name, lat: route.lat, lon: route.lon,
      });
      if (this._selected !== route) return;
      this._selected = fine;
      if (!this._following) this._fit(fine);
      this._refresh();
    } catch (err) {
      if (this._selected === route && !route.lines) {
        this._selected = null;
        this._status.replaceChildren(el("span", "sub", `${this._t.loadFailed}: ${err.message || err.code}`));
      }
    }
  }

  _describe(r) {
    const t = this._t;
    const level = r.kind === "mtb" ? (r.difficulty == null ? t.levelUnknown : `${t.level} ${r.difficulty}`) : t.road;
    return [`≈ ${r.length_km} km`, level, r.surface, r.distance_km != null && `${r.distance_km} ${t.away}`].filter(Boolean).join(" · ");
  }

  _isFavorite(id) { return this._favorites.some((f) => f.id === id); }

  async _toggleFavorite(r) {
    try {
      this._favorites = await this._hass.callWS({
        type: "biketrails/favorites/set", favorite: !this._isFavorite(r.id),
        route_id: r.id, name: r.name, lat: r.lat, lon: r.lon,
      });
      this._renderFavorites();
      this._renderList();
    } catch (err) {
      this._favs.append(el("span", "sub", `${this._t.favFailed}: ${err.message || err.code}`));
    }
  }

  _renderFavorites() {
    this._favs.hidden = !this._favorites.length;
    this._favs.replaceChildren(...this._favorites.map((f) => {
      const chip = el("button", "", `★ ${f.name}`);
      chip.addEventListener("click", () => this._select({ ...f }));
      return chip;
    }));
  }

  _renderList() {
    if (!this._config.show_list || !this._shown) return;
    const rows = this._filtered.slice(0, 80).map((r) => {
      const row = el("div", `row${r.id === this._selected?.id ? " sel" : ""}`);
      const dot = el("div", "dot");
      dot.style.background = colour(r);
      const name = el("div", "name");
      name.append(el("div", "", r.name), el("div", "sub", this._describe(r)));
      if (r.website) {
        const link = el("a", "sub", this._t.website);
        link.href = r.website;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.addEventListener("click", (e) => e.stopPropagation());
        name.append(link);
      }
      const fav = this._isFavorite(r.id);
      const star = el("button", `star${fav ? " on" : ""}`, fav ? "★" : "☆");
      star.title = fav ? this._t.removeFav : this._t.addFav;
      star.setAttribute("aria-label", `${star.title}: ${r.name}`);
      star.addEventListener("click", (e) => { e.stopPropagation(); this._toggleFavorite(r); });
      row.append(dot, name, star);
      row.addEventListener("click", () => {
        if (this._selected?.id !== r.id) return this._select(r);
        this._selected = null;
        this._refresh();
      });
      return row;
    });
    this._list.replaceChildren(...(rows.length ? rows : [el("div", "msg", this._t.none)]));
  }

  // Full screen. The popover top layer escapes dashboard cards that would trap a fixed element.
  _setFull(on) {
    if (!this._stage || on === !!this._isFull) return;
    this._isFull = on;
    this._stage.classList.toggle("full", on);
    if (on && this._stage.showPopover) {
      this._stage.setAttribute("popover", "manual");
      this._stage.showPopover();
    } else if (!on && this._stage.hasAttribute("popover")) {
      this._stage.removeAttribute("popover"); // removing it also closes the popover
    }
    this._fullBtn.textContent = on ? "✕" : "⛶";
    this._fullBtn.title = on ? this._t.exit : this._t.full;
    this._fullBtn.setAttribute("aria-label", this._fullBtn.title);
    this._draw();
  }

  _startFollow(trip) {
    if (trip) {
      try { this._selected = JSON.parse(localStorage.getItem(TRIP_ROUTE_KEY)); } catch { this._selected = null; }
      this._refresh();
    }
    this._following = true;
    this._free = this._fallback = this._wasOn = this._off = this._denied = this._awake = false;
    this._ridden = trip?.ridden || 0;
    this._started = trip?.start || Date.now();
    this._me = this._anchor = null;
    this._course = this._gap = this._tripRoute = undefined;
    this._offCount = 0;
    this._stage.classList.add("following");
    this._map.style.height = `min(${this._config.height}px, 55vh)`;
    this._setFull(true);
    this._hereBtn.hidden = true;
    this._followBtn.textContent = this._t.stop;
    // Once a second: elapsed time, and noticing that positions have stopped arriving.
    this._tick = setInterval(() => { this._saveTrip(); this._renderStatus(); }, 1000);
    this._saveTrip();
    this._keepAwake();
    this._renderStatus();
    if (!window.isSecureContext || !navigator.geolocation) return this._useEntity();
    this._watch = navigator.geolocation.watchPosition(
      ({ coords, timestamp }) => this._position({
        at: [coords.latitude, coords.longitude], acc: coords.accuracy,
        speed: coords.speed, heading: coords.heading, time: timestamp,
      }),
      (err) => {
        // A timeout or a short loss of signal recovers by itself.
        this._denied = err.code === 1;
        if (err.code === 1 || (err.code === 2 && !this._me)) this._useEntity();
      },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 30000 },
    );
  }

  // keep: interrupted rather than stopped by the rider.
  _stopFollow(keep) {
    if (!this._following) return;
    if (keep) this._saveTrip();
    else try { localStorage.removeItem(TRIP_KEY); localStorage.removeItem(TRIP_ROUTE_KEY); } catch { /* private mode */ }
    clearInterval(this._tick);
    this._stage.classList.remove("following");
    this._map.style.height = `${this._config.height}px`;
    this._following = this._fallback = false;
    if (this._watch != null) navigator.geolocation.clearWatch(this._watch);
    this._watch = null;
    this._lock?.release().catch(() => {});
    this._lock = null;
    this._followBtn.textContent = this._t.follow;
    this._renderStatus();
    this._draw();
  }

  async _keepAwake() {
    let lock = null;
    try { lock = await navigator.wakeLock?.request("screen"); } catch { /* not allowed, e.g. low battery */ }
    if (!this._following) return lock?.release().catch(() => {});
    this._lock = lock;
    this._awake = !!lock;
    lock?.addEventListener("release", () => {
      if (this._lock !== lock) return;
      this._awake = false;
      this._renderStatus();
    });
    this._renderStatus();
  }

  // The route is written only when it changes; it lets a ride resume without signal.
  _saveTrip() {
    try {
      if (this._tripRoute !== this._selected) {
        this._tripRoute = this._selected;
        localStorage.setItem(TRIP_ROUTE_KEY, JSON.stringify(this._selected?.lines ? this._selected : null));
      }
      localStorage.setItem(TRIP_KEY, JSON.stringify({
        name: this._selected?.name, start: this._started, ridden: this._ridden, at: Date.now(),
      }));
    } catch { /* private mode or full storage */ }
  }

  // Companion app location of the signed-in user, or of the entry's tracker.
  get _tracker() {
    const states = this._hass.states;
    const mine = Object.keys(states).find((id) => id.startsWith("person.") && states[id].attributes.user_id === this._hass.user?.id);
    const chosen = this._config.location_entity || this._data?.location_entity;
    const usable = (id) => id && !id.startsWith("zone.") && states[id]?.attributes.latitude != null;
    return [this._config.location_entity, mine, chosen].find(usable);
  }

  _useEntity() {
    if (this._watch != null) navigator.geolocation.clearWatch(this._watch);
    this._watch = null;
    this._fallback = true;
    this._fromEntity();
    this._renderStatus();
  }

  _fromEntity() {
    const state = this._hass.states[this._tracker];
    if (!state) return this._renderStatus();
    const { latitude, longitude, gps_accuracy: acc } = state.attributes;
    if (this._me && this._me.at[0] === latitude && this._me.at[1] === longitude) return;
    this._position({ at: [latitude, longitude], acc: acc || 0, time: Date.parse(state.last_updated) });
  }

  _position(fix) {
    if (!this._following) return;
    // Count distance only from fixes good enough not to be jitter.
    if (fix.acc <= 40) {
      const step = this._anchor ? metres(this._anchor, fix.at) : 0;
      if (!this._anchor || step > Math.max(8, fix.acc / 2)) {
        if (this._anchor) {
          this._ridden += step;
          const [east, north] = offset(this._anchor, ...fix.at);
          this._course = (Math.atan2(east, north) * 180) / Math.PI;
        }
        this._anchor = fix.at;
      }
    }
    const first = !this._me;
    this._me = fix;
    this._received = Date.now();
    if (this._gapRoute !== this._selected?.id) {
      this._gapRoute = this._selected?.id;
      this._wasOn = this._off = false;
      this._offCount = 0;
    }
    if (this._selected?.lines) {
      const gap = distanceTo(fix.at, this._selected.lines);
      const away = gap > Math.max(40, Math.min(fix.acc, 100));
      this._offCount = away ? this._offCount + 1 : 0;
      const off = away && (!this._wasOn || this._fallback || this._offCount >= 2);
      // Warn once, and only after having been on the route.
      if (off && !this._off && this._wasOn) {
        navigator.vibrate?.([200, 100, 200]);
        window.dispatchEvent(new CustomEvent("haptic", { detail: "warning" })); // companion app
      }
      this._wasOn = this._wasOn || !away;
      this._off = off;
      this._gap = gap;
    }
    if (!this._free) this._center(fix.at[0], fix.at[1], first ? 16 : this._view?.z ?? 16);
    this._renderStatus();
    this._draw();
  }

  _renderStatus() {
    const t = this._t;
    const route = this._selected;
    const status = this._status;
    if (!this._following) {
      const trip = savedTrip();
      this._resumeBtn.hidden = !trip;
      const lines = [el("div", "", route?.name || ""), el("div", "sub", route ? this._describe(route) : "")];
      if (trip) {
        lines.push(el("div", "sub", [t.interrupted, trip.name, `${(trip.ridden / 1000).toFixed(1)} km ${t.ridden}`].filter(Boolean).join(" · ")));
      }
      status.replaceChildren(...lines);
      return;
    }
    this._resumeBtn.hidden = true;
    const me = this._me;
    // Live GPS arrives every second or so; a companion app location much less often.
    const age = me ? Date.now() - (this._fallback ? me.time : this._received) : 0;
    const stale = age > (this._fallback ? 10 * STALE_MS : STALE_MS);
    let kind = "", text;
    if (!me) {
      kind = "wait";
      text = this._fallback && !this._tracker ? (this._denied ? t.denied : t.noGps) : t.waiting;
    } else if (stale) {
      kind = "wait";
      text = t.stale(clock(age));
    } else if (route?.lines && this._off) {
      kind = "off";
      text = `⚠ ${this._wasOn ? t.offRoute : t.toRoute}: ${nice(this._gap)}`;
    } else {
      text = route?.lines ? `✓ ${t.onRoute}` : t.following;
    }
    const stats = el("div", "stats");
    const speed = me?.speed != null && me.speed >= 0 && !stale ? String(Math.round(me.speed * 3.6)) : "–";
    for (const [value, label] of [
      [`${(this._ridden / 1000).toFixed(1)} km`, t.ridden], [clock(Date.now() - this._started), t.elapsed], [speed, t.speed],
    ]) {
      const cell = el("div");
      cell.append(el("b", "", value), el("span", "sub", label));
      stats.append(cell);
    }
    const gps = me && `${t.accuracy}${Math.round(me.acc)} m${me.acc > 40 ? ` · ${t.weakGps}` : ""}`;
    const notes = [[route?.name, gps].filter(Boolean).join(" · ")];
    if (this._fallback && this._denied && this._tracker) notes.push(t.denied);
    if (this._fallback && this._tracker) {
      notes.push(t.fallback(this._hass.states[this._tracker]?.attributes.friendly_name || this._tracker));
    }
    notes.push(this._awake ? t.awake : t.sleeps);
    status.replaceChildren(el("div", `banner ${kind}`, text), stats, ...notes.filter(Boolean).map((n) => el("div", "sub", n)));
  }

  // ◎: while following it recentres; otherwise it shows where you are once.
  _locate() {
    if (this._following) {
      this._free = false;
      if (this._me) this._center(this._me.at[0], this._me.at[1], Math.max(this._view?.z || 0, 16));
      return;
    }
    const show = (at) => { this._here = at; this._center(at[0], at[1], 14); this._moved(); };
    const fallback = () => {
      const a = this._hass.states[this._tracker]?.attributes;
      if (a) show([a.latitude, a.longitude]);
      else this._status.replaceChildren(el("span", "sub", this._t.noGps));
    };
    if (!navigator.geolocation) return fallback();
    navigator.geolocation.getCurrentPosition(({ coords }) => show([coords.latitude, coords.longitude]), fallback,
      { enableHighAccuracy: true, timeout: 15000 });
  }

  _center(lat, lon, z) {
    const [x, y] = project(lat, lon);
    this._view = { x, y, z };
    this._draw();
  }

  _fit(route) {
    const width = this._map.clientWidth, height = this._map.clientHeight;
    if (!width || !this._shown) return;
    let points = route ? route.lines.flat() : this._filtered.slice(0, 8).flatMap((r) => (r.length_km < 40 ? r.lines.flat() : []));
    if (!points.length) points = [this._shown.center];
    let x0 = 1, x1 = 0, y0 = 1, y1 = 0;
    for (const [lat, lon] of points) {
      const [x, y] = project(lat, lon);
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    const z = Math.log2(Math.min(width / (x1 - x0 || 1e-9), height / (y1 - y0 || 1e-9)) / 256) - 0.15;
    this._view = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: Math.max(4, Math.min(points.length > 1 ? 16 : 12, z)) };
    this._draw();
  }

  _zoomBy(delta, px, py) {
    const v = this._view;
    if (!v) return;
    const z = Math.max(4, Math.min(18, v.z + delta));
    // While following, zoom around the rider so the map stays on them.
    const keep = this._following && !this._free;
    const dx = keep ? 0 : (px ?? this._map.clientWidth / 2) - this._map.clientWidth / 2;
    const dy = keep ? 0 : (py ?? this._map.clientHeight / 2) - this._map.clientHeight / 2;
    const before = 256 * 2 ** v.z, after = 256 * 2 ** z;
    v.x += dx / before - dx / after;
    v.y += dy / before - dy / after;
    v.z = z;
    if (!keep) this._moved();
    this._draw();
  }

  _drag() {
    const pointers = new Map();
    let pinch = 0;
    const map = this._map;
    map.addEventListener("pointerdown", (e) => {
      map.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, [e.clientX, e.clientY]);
      pinch = 0;
    });
    map.addEventListener("pointermove", (e) => {
      const last = pointers.get(e.pointerId);
      if (!last || !this._view) return;
      pointers.set(e.pointerId, [e.clientX, e.clientY]);
      if (pointers.size === 1) {
        const world = 256 * 2 ** this._view.z;
        this._view.x -= (e.clientX - last[0]) / world;
        this._view.y -= (e.clientY - last[1]) / world;
        if (e.clientX !== last[0] || e.clientY !== last[1]) this._moved();
        this._draw();
      } else {
        const [a, b] = [...pointers.values()];
        const dist = Math.hypot(a[0] - b[0], a[1] - b[1]);
        const box = map.getBoundingClientRect();
        if (pinch) this._zoomBy(Math.log2(dist / pinch), (a[0] + b[0]) / 2 - box.left, (a[1] + b[1]) / 2 - box.top);
        pinch = dist;
      }
    });
    const end = (e) => { pointers.delete(e.pointerId); pinch = 0; };
    map.addEventListener("pointerup", end);
    map.addEventListener("pointercancel", end);
    map.addEventListener("dblclick", (e) => {
      const box = map.getBoundingClientRect();
      this._zoomBy(1, e.clientX - box.left, e.clientY - box.top);
    });
    map.addEventListener("wheel", (e) => {
      if (!e.ctrlKey && !e.metaKey && !this._isFull) return;
      e.preventDefault();
      const box = map.getBoundingClientRect();
      this._zoomBy(-e.deltaY / 100, e.clientX - box.left, e.clientY - box.top);
    }, { passive: false });
  }

  _tile(source, z, x, y) {
    const url = source.replace("{z}", z).replace("{x}", x).replace("{y}", y);
    let img = this._tiles.get(url);
    if (!img) {
      img = new Image();
      // OpenStreetMap refuses tiles without a referrer, which Home Assistant leaves out by default.
      if (source === OSM) img.referrerPolicy = "origin";
      img.onload = () => this._draw();
      img.src = url;
      this._tiles.set(url, img);
      if (this._tiles.size > 300) this._tiles.delete(this._tiles.keys().next().value);
    }
    return img;
  }

  _draw() {
    if (this._pending) return;
    this._pending = requestAnimationFrame(() => {
      this._pending = 0;
      this._paint();
    });
  }

  _paint() {
    const v = this._view;
    const width = this._map.clientWidth, height = this._map.clientHeight;
    if (!v || !width) return;
    const ratio = window.devicePixelRatio || 1;
    this._canvas.width = width * ratio;
    this._canvas.height = height * ratio;
    const g = this._canvas.getContext("2d");
    g.scale(ratio, ratio);
    const world = 256 * 2 ** v.z;
    const screen = (lat, lon) => {
      const [x, y] = project(lat, lon);
      return [(x - v.x) * world + width / 2, (y - v.y) * world + height / 2];
    };

    // Kartverket covers Norway; elsewhere use OpenStreetMap's tiles.
    const [lat0, lon0] = unproject(v.x, v.y);
    const norway = inNorway(lat0, lon0);
    const source = this._config.map === "osm" || (this._config.map !== "kartverket" && !norway) ? OSM : KARTVERKET;
    this._credit.textContent = source === OSM ? "© OpenStreetMap contributors" : "© Kartverket · routes © OpenStreetMap";
    const tz = Math.min(source === OSM ? 19 : 18, Math.round(v.z)), n = 2 ** tz, size = world / n;
    const left = v.x * world - width / 2, top = v.y * world - height / 2;
    for (let x = Math.floor(left / size); x * size < left + width; x++) {
      for (let y = Math.floor(top / size); y * size < top + height; y++) {
        if (x < 0 || y < 0 || x >= n || y >= n) continue;
        const img = this._tile(source, tz, x, y);
        if (img.complete && img.naturalWidth) g.drawImage(img, x * size - left, y * size - top, size + 0.5, size + 0.5);
      }
    }

    g.lineJoin = g.lineCap = "round";
    const stroke = (lines, style, lineWidth) => {
      g.strokeStyle = style;
      g.lineWidth = lineWidth;
      g.beginPath();
      for (const line of lines) line.forEach(([lat, lon], i) => g[i ? "lineTo" : "moveTo"](...screen(lat, lon)));
      g.stroke();
    };
    const chosen = this._selected?.lines ? this._selected : null;
    const others = this._filtered.filter((r) => r.id !== chosen?.id);
    const thick = Math.max(2.5, Math.min(5, v.z - 9));
    g.globalAlpha = chosen ? 0.3 : 0.9;
    for (const r of others) stroke(r.lines, "#fff", thick + 2);
    for (const r of others) stroke(r.lines, colour(r), thick);
    g.globalAlpha = 1;
    if (chosen) {
      stroke(chosen.lines, "rgba(255,235,59,0.75)", thick + 10);
      stroke(chosen.lines, "#13222a", thick + 4);
      stroke(chosen.lines, colour(chosen), thick + 1);
    }

    const dot = (at, fill, radius) => {
      g.fillStyle = fill;
      g.strokeStyle = "#fff";
      g.lineWidth = 2.5;
      g.beginPath();
      g.arc(...screen(...at), radius, 0, 2 * Math.PI);
      g.fill();
      g.stroke();
    };
    if (chosen) dot(chosen.lines[0][0], "#2e9d3a", 6);
    else if (this._shown) dot(this._shown.center, "#e53935", 6);
    const me = this._following ? this._me?.at : this._here;
    if (!me) return;
    const [x, y] = screen(...me);
    if (this._following && this._me.acc) {
      g.fillStyle = "rgba(30,136,229,0.15)";
      g.beginPath();
      g.arc(x, y, (this._me.acc / (40075016 * Math.cos((me[0] * Math.PI) / 180))) * world, 0, 2 * Math.PI);
      g.fill();
    }
    const heading = this._following ? this._me.heading ?? this._course : null;
    if (heading == null || Number.isNaN(heading)) return dot(me, "#1e88e5", 8);
    g.save();
    g.translate(x, y);
    g.rotate((heading * Math.PI) / 180);
    g.fillStyle = "#1e88e5";
    g.strokeStyle = "#fff";
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(0, -15);
    g.lineTo(10, 11);
    g.lineTo(0, 5);
    g.lineTo(-10, 11);
    g.closePath();
    g.fill();
    g.stroke();
    g.restore();
  }
}

if (!customElements.get(TAG)) {
  customElements.define(TAG, BiketrailsCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: TAG, name: "Biketrails", description: "Bike trails on a map, with GPS follow" });
}
})();
