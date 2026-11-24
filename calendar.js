// Native 3-day calendar view built from Google Calendar "secret address in iCal format" feeds.
// Google refuses to load calendar.google.com/r/... inside an iframe (403), so we fetch the
// .ics feed directly (allowed by host_permissions) and render it ourselves.
import ICAL from "./lib/ical.min.js";

const DAYS = 3;
const CACHE_KEY = "calCache";
const STALE_MS = 5 * 60 * 1000;
const COLORS = ["#6fa8ff", "#ff7a1a", "#b9a6ff", "#86efac", "#ff8f8f", "#5fd4ff"];

export function parseIcsUrls(text) {
  return (text || "")
    .split(/\s+/)
    .map((s) => s.trim().replace(/^webcal:\/\//i, "https://"))
    .filter((s) => /^https:\/\/\S+\.ics(\?\S*)?$/i.test(s));
}

function startOfDay(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }

async function fetchCalendar(url, calIndex, rangeStart, rangeEnd) {
  const res = await fetch(url, { cache: "no-store", credentials: "omit" });
  if (!res.ok) throw new Error(`Calendar ${calIndex + 1}: HTTP ${res.status}`);
  const root = new ICAL.Component(ICAL.parse(await res.text()));

  for (const tz of root.getAllSubcomponents("vtimezone")) {
    try { ICAL.TimezoneService.register(tz); } catch { /* ignore bad tz */ }
  }

  const masters = new Map();
  const loose = [];
  const exceptions = [];
  for (const ve of root.getAllSubcomponents("vevent")) {
    if (ve.hasProperty("recurrence-id")) exceptions.push(ve);
    else masters.set(ve.getFirstPropertyValue("uid"), new ICAL.Event(ve));
  }
  for (const ve of exceptions) {
    const ev = new ICAL.Event(ve);
    const master = masters.get(ev.uid);
    if (master) master.relateException(ev);
    else loose.push(ev);
  }

  const out = [];
  const push = (item, s, e, allDay) => {
    if (item.component.getFirstPropertyValue("status") === "CANCELLED") return;
    if (e > rangeStart && s < rangeEnd) {
      out.push({
        title: item.summary || "(No title)",
        location: item.location || "",
        start: s.getTime(),
        end: e.getTime(),
        allDay,
        cal: calIndex,
      });
    }
  };

  const WEEK = 7 * 86400000;
  for (const ev of [...masters.values(), ...loose]) {
    if (!ev.isRecurring()) {
      push(ev, ev.startDate.toJSDate(), ev.endDate.toJSDate(), ev.startDate.isDate);
      continue;
    }
    const it = ev.iterator();
    let next, guard = 0;
    while ((next = it.next()) && guard++ < 50000) {
      const s = next.toJSDate();
      if (s >= rangeEnd) break;
      if (s.getTime() + WEEK < rangeStart.getTime()) continue; // cheap skip of old occurrences
      const d = ev.getOccurrenceDetails(next);
      push(d.item, d.startDate.toJSDate(), d.endDate.toJSDate(), d.startDate.isDate);
    }
  }
  return out;
}

async function loadEvents(urls, force, rangeStart, rangeEnd) {
  const key = urls.join("\n") + "|" + rangeStart.toDateString() + "|" + rangeEnd.toDateString();

  const { [CACHE_KEY]: cache } = await chrome.storage.local.get(CACHE_KEY);
  const fresh = cache && cache.key === key && Date.now() - cache.fetchedAt < STALE_MS;
  if (fresh && !force) return { events: cache.events, stale: false };

  const results = await Promise.allSettled(urls.map((u, i) => fetchCalendar(u, i, rangeStart, rangeEnd)));
  const events = results.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
  const errors = results.filter((r) => r.status === "rejected").map((r) => r.reason.message);

  if (errors.length === urls.length && cache?.key === key) {
    return { events: cache.events, stale: true, errors }; // all failed: show last good data
  }
  await chrome.storage.local.set({ [CACHE_KEY]: { key, fetchedAt: Date.now(), events } });
  return { events, stale: false, errors };
}

const fmtTime = (t) => new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

function dayColumn(day, events, now) {
  const dayStart = day.getTime();
  const dayEnd = addDays(day, 1).getTime();
  const isToday = startOfDay(now).getTime() === dayStart;
  const inDay = events.filter((e) => e.end > dayStart && e.start < dayEnd);
  const allDay = inDay.filter((e) => e.allDay);
  const timed = inDay.filter((e) => !e.allDay).sort((a, b) => a.start - b.start);

  const col = document.createElement("div");
  col.className = "cal-day" + (isToday ? " today" : "");

  const head = document.createElement("a");
  head.className = "cal-day-head";
  head.target = "_blank";
  head.href = `https://calendar.google.com/calendar/u/0/r/day/${day.getFullYear()}/${day.getMonth() + 1}/${day.getDate()}`;
  head.textContent = (isToday ? "Today · " : "") + day.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
  col.append(head);

  for (const e of allDay) {
    const chip = document.createElement("div");
    chip.className = "cal-allday";
    chip.style.setProperty("--c", COLORS[e.cal % COLORS.length]);
    chip.textContent = e.title;
    chip.title = e.title;
    col.append(chip);
  }

  const list = document.createElement("div");
  list.className = "cal-list";
  let nowPlaced = !isToday;
  for (const e of timed) {
    if (!nowPlaced && e.start > now.getTime()) {
      list.append(Object.assign(document.createElement("div"), { className: "cal-now" }));
      nowPlaced = true;
    }
    const item = document.createElement("div");
    item.className = "cal-event";
    if (e.end <= now.getTime()) item.classList.add("past");
    else if (e.start <= now.getTime()) item.classList.add("current");
    item.style.setProperty("--c", COLORS[e.cal % COLORS.length]);

    const time = document.createElement("div");
    time.className = "cal-time";
    time.textContent = e.start < dayStart
      ? `until ${fmtTime(e.end)}`
      : e.end > dayEnd ? `${fmtTime(e.start)} →` : `${fmtTime(e.start)} – ${fmtTime(e.end)}`;
    const title = document.createElement("div");
    title.className = "cal-title";
    title.textContent = e.title;
    item.append(time, title);
    if (e.location) {
      const loc = document.createElement("div");
      loc.className = "cal-loc";
      loc.textContent = e.location;
      item.append(loc);
    }
    item.title = [e.title, e.location].filter(Boolean).join("\n");
    list.append(item);
  }
  if (!nowPlaced) list.append(Object.assign(document.createElement("div"), { className: "cal-now" }));
  if (!allDay.length && !timed.length) {
    list.append(Object.assign(document.createElement("div"), { className: "cal-empty", textContent: "Nothing scheduled" }));
  }
  col.append(list);
  return col;
}

const shortTime = (t) => {
  const d = new Date(t);
  const h = d.getHours() % 12 || 12;
  const m = d.getMinutes();
  return `${h}${m ? ":" + String(m).padStart(2, "0") : ""}${d.getHours() < 12 ? "a" : "p"}`;
};

// Rolling 30-day grid: starts on the Sunday of this week, runs until at least today + 29.
function monthRange(now) {
  const today = startOfDay(now);
  const gridStart = addDays(today, -today.getDay());
  const weeks = Math.ceil((today.getDay() + 30) / 7);
  return { gridStart, weeks, rangeEnd: addDays(gridStart, weeks * 7), lastDay: addDays(today, 29) };
}

function monthGrid(events, now) {
  const { gridStart, weeks, lastDay } = monthRange(now);
  const today = startOfDay(now);
  const MAX = 3;

  const grid = document.createElement("div");
  grid.className = "cal-month";
  grid.style.gridTemplateRows = `auto repeat(${weeks}, minmax(0, 1fr))`;

  for (const name of ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]) {
    grid.append(Object.assign(document.createElement("div"), { className: "cal-wd", textContent: name }));
  }

  for (let i = 0; i < weeks * 7; i++) {
    const day = addDays(gridStart, i);
    const dayStart = day.getTime();
    const dayEnd = addDays(day, 1).getTime();

    const cell = document.createElement("a");
    cell.className = "cal-cell";
    if (dayStart === today.getTime()) cell.classList.add("today");
    if (day < today || day > lastDay) cell.classList.add("dim");
    cell.target = "_blank";
    cell.href = `https://calendar.google.com/calendar/u/0/r/day/${day.getFullYear()}/${day.getMonth() + 1}/${day.getDate()}`;

    const num = document.createElement("div");
    num.className = "cal-num";
    num.textContent = day.getDate() === 1 || i === 0
      ? day.toLocaleDateString([], { month: "short", day: "numeric" })
      : day.getDate();
    cell.append(num);

    const dayEvents = events
      .filter((e) => e.end > dayStart && e.start < dayEnd)
      .sort((a, b) => (b.allDay - a.allDay) || a.start - b.start);

    for (const e of dayEvents.slice(0, MAX)) {
      const chip = document.createElement("div");
      chip.className = "cal-chip" + (e.allDay ? " allday" : "");
      chip.style.setProperty("--c", COLORS[e.cal % COLORS.length]);
      chip.textContent = e.allDay || e.start < dayStart ? e.title : `${shortTime(e.start)} ${e.title}`;
      cell.append(chip);
    }
    if (dayEvents.length > MAX) {
      cell.append(Object.assign(document.createElement("div"), { className: "cal-more", textContent: `+${dayEvents.length - MAX} more` }));
    }
    cell.title = dayEvents.length
      ? dayEvents.map((e) => (e.allDay ? "All day" : `${fmtTime(e.start)}–${fmtTime(e.end)}`) + "  " + e.title).join("\n")
      : day.toDateString();
    grid.append(cell);
  }
  return grid;
}

export async function renderNativeCalendar(wrap, urls, { force = false, view = "30day" } = {}) {
  wrap.className = "frame-wrap native";
  if (!wrap.querySelector(".cal-grid, .cal-month")) {
    wrap.replaceChildren(Object.assign(document.createElement("div"), { className: "cal-status", textContent: "Loading calendar…" }));
  }
  try {
    const now = new Date();
    const [rangeStart, rangeEnd] = view === "3day"
      ? [startOfDay(now), addDays(startOfDay(now), DAYS)]
      : [monthRange(now).gridStart, monthRange(now).rangeEnd];
    const { events, stale, errors = [] } = await loadEvents(urls, force, rangeStart, rangeEnd);
    window.dispatchEvent(new CustomEvent("cal-events", { detail: events }));
    let grid;
    if (view === "3day") {
      grid = document.createElement("div");
      grid.className = "cal-grid";
      for (let i = 0; i < DAYS; i++) grid.append(dayColumn(addDays(rangeStart, i), events, now));
    } else {
      grid = monthGrid(events, now);
    }
    const nodes = [grid];
    if (errors.length) {
      nodes.push(Object.assign(document.createElement("div"), {
        className: "cal-error",
        textContent: (stale ? "Showing cached events. " : "") + errors.join(" · "),
      }));
    }
    wrap.replaceChildren(...nodes);
  } catch (err) {
    wrap.className = "frame-wrap placeholder";
    wrap.replaceChildren(`Couldn't load calendar: ${err.message}`);
  }
}
