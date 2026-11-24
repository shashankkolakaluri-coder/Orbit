import { parseIcsUrls, renderNativeCalendar } from "./calendar.js";
import { pageIdFromUrl, renderNativeNotion } from "./notion.js";
import { initHabits, migrateLog, HABIT_COLORS, OLD_HABIT_COLORS } from "./habits.js";
import { initSearch } from "./search.js";
import { initSheets } from "./sheets.js";
import { initBookmarks } from "./bookmarks.js";
import { initShortcuts } from "./shortcuts.js";

const $ = (s) => document.querySelector(s);

// v1.0/1.1 default — Google returns 403 for it inside an iframe, so treat it as unset.
const OLD_CAL_DEFAULT = "https://calendar.google.com/calendar/u/0/r/customday";
const SEED_NOTION_URL = ""; // set in ⚙ (kept out of source control)
const SEED_CAL_URL = "";    // set in ⚙ (kept out of source control)

const DEFAULTS = {
  config: {
    notionUrl: "",
    calendarUrl: "",
  },
  habits: [],      // [{ id, name, identity, emoji, color, goal, created }]
  habitLog: {},    // { "YYYY-MM-DD": { habitId: count } }
};

let state = {};

// ---------- utils ----------
function dayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }

function el(tag, attrs = {}, ...children) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") n.className = v;
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v);
  }
  n.append(...children);
  return n;
}

async function load() {
  const s = await chrome.storage.local.get(Object.keys(DEFAULTS));
  state = {
    config: { ...DEFAULTS.config, ...s.config },
    habits: s.habits ?? [],
    habitLog: migrateLog(s.habitLog),
  };
  if (state.config.calendarUrl === OLD_CAL_DEFAULT) state.config.calendarUrl = "";
  // One-time cleanup: SAT tracker was removed in v1.6
  chrome.storage.local.remove("sat");
  // Upgrade habits from the old plain list
  state.habits.forEach((h, i) => {
    h.color ??= HABIT_COLORS[i % HABIT_COLORS.length];
    for (const oldList of OLD_HABIT_COLORS) {        // move older default colors onto the current palette
      const i2 = oldList.indexOf(h.color);
      if (i2 >= 0) { h.color = HABIT_COLORS[i2]; break; }
    }
    h.goal ??= 1;
    delete h.archived; // Archive/History removed in v1.8
    h.created ??= Object.keys(state.habitLog).filter((k) => state.habitLog[k][h.id]).sort()[0] || dayKey();
  });
  if (!state.config.notionSeeded) {
    if (!state.config.notionUrl) state.config.notionUrl = SEED_NOTION_URL;
    state.config.notionSeeded = true;
    await chrome.storage.local.set({ config: state.config });
  }
  if (!state.config.calSeeded) {
    if (!state.config.calendarUrl) state.config.calendarUrl = SEED_CAL_URL;
    state.config.calSeeded = true;
    await chrome.storage.local.set({ config: state.config });
  }
}
const save = (keys) => chrome.storage.local.set(Object.fromEntries(keys.map((k) => [k, state[k]])));

// ---------- clock ----------
function tick() {
  const now = new Date();
  const h = now.getHours();
  $("#greeting").textContent = h < 5 ? "Good night" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
  // "1:15" in serif, "pm" in italic
  const parts = now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }).split(/\s+/);
  const clock = $("#clock");
  const em = document.createElement("em");
  em.textContent = (parts[1] || "").toLowerCase();
  clock.replaceChildren(parts[0], ...(parts[1] ? [em] : []));
  $("#date").textContent = now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });
}

// ---------- habits (see habits.js) ----------
let habitsUI;

// ---------- embeds ----------
function renderFrame(name, url, emptyMsg) {
  const wrap = $(`#${name}-frame`);
  const open = $(`#${name}-open`);
  const valid = /^https:\/\//i.test(url || "");
  if (!valid) {
    wrap.className = "frame-wrap placeholder";
    wrap.replaceChildren(emptyMsg);
    open.removeAttribute("href");
    open.setAttribute("aria-disabled", "true");
    return;
  }
  open.href = url;
  open.removeAttribute("aria-disabled");
  const existing = wrap.querySelector("iframe");
  if (existing && existing.dataset.src === url) return; // don't reload unchanged frames
  wrap.className = "frame-wrap";
  const f = el("iframe", { src: url, loading: "lazy", referrerpolicy: "no-referrer-when-downgrade" });
  f.dataset.src = url;
  wrap.replaceChildren(f);
}

let lastCalConfig = null;
function renderCalendar(force = false) {
  const raw = state.config.calendarUrl;
  const icsUrls = parseIcsUrls(raw);
  const wrap = $("#calendar-frame");
  const open = $("#calendar-open");
  if (icsUrls.length) {
    $("#cal-view").hidden = false;
    open.href = "https://calendar.google.com/calendar/u/0/r";
    open.removeAttribute("aria-disabled");
    const view = state.config.calView || "30day";
    document.querySelectorAll("#cal-view button").forEach((b) => b.classList.toggle("active", b.dataset.view === view));
    const sig = raw + "|" + view;
    if (!force && lastCalConfig === sig && wrap.querySelector(".cal-grid, .cal-month")) return;
    lastCalConfig = sig;
    renderNativeCalendar(wrap, icsUrls, { force, view });
  } else {
    lastCalConfig = raw;
    $("#cal-view").hidden = true;
    renderFrame("calendar", raw, "Paste your Google Calendar secret iCal address in ⚙ settings.");
  }
}

let lastNotionConfig = null;
function renderNotion(force = false) {
  const { notionUrl, notionToken } = state.config;
  const wrap = $("#notion-frame");
  const open = $("#notion-open");
  const isPublicSite = /\.notion\.site\//i.test(notionUrl || "");
  if (notionToken && pageIdFromUrl(notionUrl)) {
    open.href = notionUrl;
    open.removeAttribute("aria-disabled");
    const sig = notionUrl + "|" + notionToken;
    if (!force && lastNotionConfig === sig && wrap.querySelector(".nt-page")) return;
    lastNotionConfig = sig;
    renderNativeNotion(wrap, { token: notionToken, url: notionUrl }, { force });
  } else if (isPublicSite || !notionUrl) {
    $("#notion").classList.remove("paper");
    lastNotionConfig = null;
    renderFrame("notion", notionUrl, "Paste a Notion page URL in ⚙ settings.");
  } else {
    // Notion's app refuses iframes; needs an integration token for the native view.
    $("#notion").classList.remove("paper");
    lastNotionConfig = null;
    open.href = notionUrl;
    open.removeAttribute("aria-disabled");
    wrap.className = "frame-wrap placeholder";
    wrap.replaceChildren("Add your Notion integration token in ⚙ to show this page here.");
  }
}

function renderEmbeds() {
  renderNotion();
  renderCalendar();
}

document.querySelectorAll("[data-reload]").forEach((b) =>
  b.addEventListener("click", () => {
    if (b.dataset.reload === "notion" && state.config.notionToken) {
      renderNotion(true);
      return;
    }
    if (b.dataset.reload === "calendar" && parseIcsUrls(state.config.calendarUrl).length) {
      renderCalendar(true);
      return;
    }
    const f = $(`#${b.dataset.reload}-frame iframe`);
    if (f) f.src = f.dataset.src;
  })
);

document.querySelectorAll("#cal-view button").forEach((b) =>
  b.addEventListener("click", () => {
    if (state.config.calView === b.dataset.view) return;
    state.config.calView = b.dataset.view;
    save(["config"]);
    renderCalendar();
  })
);

// ---------- settings ----------
const dlg = $("#settings");
const form = $("#settings-form");

$("#open-settings").addEventListener("click", () => {
  form.notionUrl.value = state.config.notionUrl;
  form.notionToken.value = state.config.notionToken || "";
  form.calendarUrl.value = state.config.calendarUrl;
  form.newTabTakeover.checked = state.config.newTabTakeover !== false;
  dlg.showModal();
});
$("#settings-cancel").addEventListener("click", () => dlg.close());

form.addEventListener("submit", () => {
  state.config.notionUrl = form.notionUrl.value.trim();
  state.config.notionToken = form.notionToken.value.trim();
  state.config.calendarUrl = form.calendarUrl.value.trim();
  state.config.newTabTakeover = form.newTabTakeover.checked;
  save(["config"]);
  renderAll();
});

// ---------- backup / restore ----------
const BACKUP_KEYS = ["habits", "habitLog", "config", "appShortcuts"];

$("#backup-export").addEventListener("click", async () => {
  const data = await chrome.storage.local.get(BACKUP_KEYS);
  if (data.config) data.config = { ...data.config, notionToken: undefined }; // never write secrets to disk
  const blob = new Blob(
    [JSON.stringify({ app: "home-dashboard", version: chrome.runtime.getManifest().version, exported: new Date().toISOString(), ...data }, null, 2)],
    { type: "application/json" }
  );
  const a = Object.assign(document.createElement("a"), {
    href: URL.createObjectURL(blob),
    download: `dashboard-backup-${dayKey()}.json`,
  });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  await chrome.storage.local.set({ lastBackup: dayKey() });
  $("#backup-status").textContent = `Backed up ${data.habits?.length || 0} habits and ${Object.keys(data.habitLog || {}).length} days of history.`;
});

$("#backup-import").addEventListener("click", () => $("#backup-file").click());
$("#backup-file").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (data.app !== "home-dashboard" || !Array.isArray(data.habits)) throw new Error("not a dashboard backup");
    const days = Object.keys(data.habitLog || {}).length;
    if (!confirm(`Restore ${data.habits.length} habits and ${days} days of history from ${data.exported?.slice(0, 10) || "backup"}?\nThis replaces your current habits.`)) return;
    const cur = await chrome.storage.local.get("config");
    const config = { ...(data.config || {}), notionToken: cur.config?.notionToken || "" }; // keep this install's token
    await chrome.storage.local.set({ habits: data.habits, habitLog: migrateLog(data.habitLog), config, ...(data.appShortcuts ? { appShortcuts: data.appShortcuts } : {}) });
    $("#backup-status").textContent = `Restored ${data.habits.length} habits and ${days} days of history.`;
  } catch (err) {
    $("#backup-status").textContent = `Couldn't restore: ${err.message}`;
  }
});

// ---------- boot ----------
function renderAll() { habitsUI.render(); renderEmbeds(); }

// Keep multiple open tabs in sync
chrome.storage.onChanged.addListener(async (changes, area) => {
  if (area !== "local") return;
  if (Object.keys(changes).every((k) => k === "calCache" || k === "notionCache")) return; // our own cache writes
  await load();
  habitsUI?.render();
  renderEmbeds();
});

// Re-render at midnight so checkboxes reset for the new day
let lastDay = dayKey();
setInterval(() => {
  tick();
  if (dayKey() !== lastDay) { lastDay = dayKey(); habitsUI?.render(); renderCalendar(true); }
}, 15000);

// Refresh calendar every 5 min (also updates past/current highlighting)
setInterval(() => { if (parseIcsUrls(state.config.calendarUrl).length) renderCalendar(true); }, 5 * 60 * 1000);

// Refresh Notion every 2 min, and when you come back to the tab
setInterval(() => { if (state.config.notionToken) renderNotion(true); }, 2 * 60 * 1000);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && state.config.notionToken) renderNotion(true);
});

initSearch();
initBookmarks();
initShortcuts();
initSheets();

(async () => {
  tick();
  await load();
  habitsUI = initHabits({ getState: () => state, save });
  renderAll();
})();
