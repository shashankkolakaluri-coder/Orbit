import { TIMER_MS, dayKey, addDays, isActive, inWindow, history, summary, isVague, clean } from "./logic.js";
import { KEY, update } from "./store.js";

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const WEEK = [1, 2, 3, 4, 5, 6, 0]; // Monday first

const LAMP = `<svg viewBox="0 0 240 240" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round">
  <path d="M20 212h200"/><path d="M62 212v-10a26 10 0 0 1 52 0v10"/><path d="M88 192 62 122l58-54"/>
  <circle cx="62" cy="122" r="7" fill="currentColor"/><path d="m108 52 26-24 58 52-58 22z" fill="#fff"/><path d="m150 108 8 22M174 98l16 18M128 114l-2 22"/></svg>`;

function el(tag, attrs = {}, ...children) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) n.setAttribute(k, v === true ? "" : v);
  }
  n.append(...children.filter((c) => c != null && c !== false));
  return n;
}
const button = (label, onclick, cls = "") => el("button", { type: "button", class: cls, onclick }, label);

export function initJustStart() {
  const root = el("div", { id: "js-root" });
  document.body.prepend(root);

  let data;
  // Per-tab choices; everything that matters is in storage.
  let opened = false;    // Now screen opened from the quiet line
  let dismissed = false; // "Orbit" pressed
  let editing = false;
  let finished = false;
  let keptGoingSince = null;
  let shown = "";
  let lastDay = dayKey(new Date());

  const act = async (change) => { data = await update(change); render(); };
  const refresh = () => act();

  function mode(now, today) {
    if (editing || !data.habit) return !data.habit && dismissed ? "none" : "setup";
    if (data.timer) return dismissed ? "quiet" : "timer";
    if (keptGoingSince) return "kept";
    if (finished) return "finished";
    if (opened) return "now";
    const h = data.habit;
    const due = today >= h.start && isActive(h, today) && inWindow(h, now) && !data.log[today];
    return due && !dismissed ? "now" : "quiet";
  }

  const close = () => { opened = finished = editing = false; keptGoingSince = null; dismissed = true; render(); };

  const start = () => { dismissed = false; act((d) => ({ ...d, timer: { day: dayKey(new Date()), start: Date.now() } })); };
  const answer = (day, value) => act((d) => ({ ...d, timer: null, log: { ...d.log, [day]: value } }));
  const doneNow = () => {
    const day = data.timer?.day ?? dayKey(new Date());
    finished = true;
    answer(day, "done");
  };

  function header() {
    const menu = el("details", { class: "js-menu" },
      el("summary", { "aria-label": "Menu" }, "•••"),
      el("div", {},
        data.habit && button("Edit habit", () => { editing = true; render(); }),
        button("Back up or restore", () => { menu.open = false; document.getElementById("open-settings").click(); })));
    return el("header", {},
      el("strong", {}, "Just Start"),
      el("nav", {}, el("span", { class: "js-current", "aria-current": "page" }, "Now"), button("Orbit", close), menu));
  }

  function squares(days, today) {
    const h = data.habit;
    const pending = today >= h.start && isActive(h, today) && data.log[today] !== "done";
    const items = Array.from({ length: 14 }, (_, i) => {
      const d = days[i];
      const cls = d ? (d.done ? "done" : "missed") : pending && i === days.length ? "today" : "empty";
      const label = d ? `${d.day}: ${d.done ? "done" : "missed"}` : cls === "today" ? "Today, not done yet" : "Not counted yet";
      return el("li", { class: cls, title: label, "aria-label": label });
    });
    return el("ol", { class: "js-squares" }, ...items);
  }

  function nowScreen(m, today) {
    const h = data.habit;
    const days = history(data, today);
    const active = today >= h.start && isActive(h, today);
    const answered = data.log[today];
    const yesterday = addDays(today, -1);
    const was = data.log[yesterday];

    let cue = `Right after I ${h.after}`;
    let note = "Two minutes counts as done. You can stop there.";
    let big = null;
    let actions = [];
    if (m === "timer") {
      cue = "Keep going";
      note = null;
      big = el("p", { class: "js-action js-clock", role: "timer" });
      actions = [button("Done early", doneNow, "js-primary"), button("Stop", () => act((d) => ({ ...d, timer: null })))];
    } else if (m === "finished") {
      cue = `Done. ${summary(days)}`;
      note = null;
      actions = [button("Keep going", () => { finished = false; keptGoingSince = Date.now(); render(); }, "js-primary"), button("Close", close)];
    } else if (m === "kept") {
      cue = "Keep going";
      note = null;
      big = el("p", { class: "js-action js-clock", role: "timer" });
      actions = [button("Close", close, "js-primary")];
    } else if (answered === "done") {
      note = "Done for today";
      actions = [button("Close", close, "js-primary")];
    } else if (!active) {
      note = today < h.start ? (h.start === addDays(today, 1) ? "Starts tomorrow" : `Starts ${h.start}`) : "Today is a day off";
      actions = [button("Close", close, "js-primary")];
    } else {
      actions = [
        button("Start two minutes", start, "js-primary"),
        button("I did it", doneNow),
        answered === "skip" ? button("Close", close) : button("Not today", () => { opened = false; answer(today, "skip"); }),
      ];
    }

    return el("main", { class: "js-now" },
      el("section", { class: "js-top" },
        header(),
        el("div", { class: "js-hero" },
          el("div", {},
            el("p", { class: "js-line" }, cue),
            el("h1", { class: "js-action" }, h.will[0].toUpperCase() + h.will.slice(1)),
            big,
            note && el("p", { class: "js-line" }, note),
            el("div", { class: "js-buttons" }, ...actions)),
          (() => { const d = el("div", { class: "js-lamp" }); d.innerHTML = LAMP; return d; })())),
      el("section", { class: "js-bottom" },
        el("div", { class: "js-facts" },
          el("strong", {}, summary(days)),
          el("span", {}, "A missed day costs one square")),
        squares(days, today),
        was && el("p", { class: "js-yesterday" },
          `Yesterday: ${was === "done" ? "done" : "missed"}. `,
          button(was === "done" ? "Mark it missed" : "Mark it done", () => answer(yesterday, was === "done" ? "miss" : "done"), "js-link"))));
  }

  function setupScreen(today) {
    const h = data.habit;
    const input = (name, value, extra = {}) => el("input", { name, value: value ?? "", maxlength: "80", autocomplete: "off", ...extra });
    const error = el("p", { class: "js-error", role: "alert" });
    const days = h?.days ?? WEEK;
    const form = el("form", { class: "js-form", novalidate: true },
      el("h1", {}, h ? "Edit your habit" : "Pick one habit"),
      el("label", {}, "Right after I", input("after", h?.after, { placeholder: "something you already do" })),
      el("label", {}, "I will", input("will", h?.will, { placeholder: "the first physical action" })),
      el("label", {}, "Night before, set up (optional)", input("prep", h?.prep)),
      el("div", { class: "js-times" },
        el("label", {}, "Show it from", input("from", h?.from ?? "19:00", { type: "time" })),
        el("label", {}, "to", input("to", h?.to ?? "21:00", { type: "time" }))),
      el("fieldset", {}, el("legend", {}, "Days"),
        ...WEEK.map((n) => el("label", { title: DAY_NAMES[n] },
          el("input", { type: "checkbox", name: "days", value: String(n), checked: days.includes(n), "aria-label": DAY_NAMES[n] }),
          el("span", { "aria-hidden": "true" }, DAY_NAMES[n][0])))),
      error,
      el("div", { class: "js-buttons" },
        el("button", { type: "submit", class: "js-primary" }, h ? "Save" : "Start tomorrow"),
        h && button("Cancel", () => { editing = false; render(); })));

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const f = new FormData(form);
      const next = {
        after: clean(f.get("after"), /^(right\s+)?after\s+i\s+/i),
        will: clean(f.get("will"), /^i\s+will\s+/i),
        prep: f.get("prep").trim(),
        from: f.get("from"),
        to: f.get("to"),
        days: f.getAll("days").map(Number),
        start: h?.start ?? addDays(today, 1),
      };
      const fail = (name, text) => { error.textContent = text; form.elements.namedItem(name)?.focus?.(); };
      if (!next.after) return fail("after", "Name something you already do every day.");
      if (isVague(next.will)) return fail("will", "What is the first thing your hands do? Name that action and what it's done to.");
      if (!next.from || !next.to || next.to <= next.from) return fail("to", "The end time has to be later than the start, on the same day.");
      if (!next.days.length) return fail("days", "Pick at least one day.");
      editing = false;
      act((d) => ({ ...d, habit: next }));
    });

    return el("main", { class: "js-setup" }, header(), form);
  }

  function quietLine(today) {
    const h = data.habit;
    const state = data.timer ? "timer running" : data.log[today] === "done" ? "done today"
      : data.log[today] === "skip" ? "not today" : today < h.start ? "starts tomorrow" : `after I ${h.after}`;
    return el("div", { class: "js-quiet" },
      button(`● ${h.will[0].toUpperCase() + h.will.slice(1)}, ${state}`, () => { opened = true; dismissed = false; render(); }, "js-link"));
  }

  function render() {
    const now = new Date();
    const today = dayKey(now);
    const m = mode(now, today);
    // Rebuild only when something changed, so typing and keyboard focus survive the ticks.
    const sig = JSON.stringify([m, today, m === "setup" ? data.habit : data]);
    if (sig !== shown) {
      shown = sig;
      const full = m !== "quiet" && m !== "none";
      root.className = full ? "js-full" : "";
      root.replaceChildren(...(m === "none" ? [] : [m === "quiet" ? quietLine(today) : m === "setup" ? setupScreen(today) : nowScreen(m, today)]));
      document.body.classList.toggle("js-quiet-on", m === "quiet");
      for (const node of document.querySelectorAll("#canvas, #rail, #open-settings")) node.inert = full;
    }
    const clock = root.querySelector(".js-clock");
    if (clock) {
      const s = keptGoingSince
        ? Math.floor((Date.now() - keptGoingSince) / 1000)
        : Math.max(0, Math.ceil((data.timer.start + TIMER_MS - Date.now()) / 1000));
      clock.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    }
  }

  // While the screen covers Orbit, its keyboard shortcuts stay off. Esc goes to Orbit.
  window.addEventListener("keydown", (e) => {
    if (!root.classList.contains("js-full") || document.querySelector("dialog[open]")) return;
    e.stopPropagation();
    if (e.key === "Escape") close();
  }, true);

  chrome.storage.onChanged.addListener((changes, area) => { if (area === "local" && changes[KEY]) refresh(); });
  setInterval(() => {
    if (!data) return;
    const expired = data.timer && Date.now() >= data.timer.start + TIMER_MS;
    if (expired) { finished = !dismissed; refresh(); }
    else if (dayKey(new Date()) !== lastDay) { lastDay = dayKey(new Date()); refresh(); } // write yesterday's miss
    else render();
  }, 500);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
  refresh();
}
