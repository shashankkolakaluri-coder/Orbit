// Side buttons that open Habits / Tasks / Calendar as large boxes on top of the page.
// Each button also shows a live one-line summary.

const IDS = ["habits", "notion", "calendar", "bookmarks"];
const KEYS = { h: "habits", t: "notion", c: "calendar", b: "bookmarks" };

export function initSheets() {
  const backdrop = document.getElementById("sheet-backdrop");
  let openId = null;

  function open(id) {
    if (openId === id) return close();
    if (openId) document.getElementById(openId).classList.remove("open");
    openId = id;
    document.getElementById(id).classList.add("open");
    backdrop.hidden = false;
    document.querySelectorAll(".rail-btn").forEach((b) => b.classList.toggle("active", b.dataset.open === id));
    window.dispatchEvent(new Event("resize")); // let the calendar etc. re-fit
    if (id === "bookmarks") setTimeout(() => document.getElementById("bm-search")?.focus(), 30);
  }
  function close() {
    if (!openId) return;
    document.getElementById(openId).classList.remove("open");
    openId = null;
    backdrop.hidden = true;
    document.querySelectorAll(".rail-btn").forEach((b) => b.classList.remove("active"));
  }

  document.querySelectorAll(".rail-btn").forEach((b) => b.addEventListener("click", () => open(b.dataset.open)));
  backdrop.addEventListener("click", close);

  // ✕ button in each box
  for (const id of IDS) {
    const tools = document.querySelector(`#${id} .panel-head .tools`);
    const x = document.createElement("button");
    x.className = "icon-btn sheet-close";
    x.title = "Close (Esc)";
    x.textContent = "✕";
    x.addEventListener("click", close);
    tools.append(x);
  }

  document.addEventListener("keydown", (e) => {
    if (document.querySelector("dialog[open]")) return; // let dialogs handle Esc
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
    if (e.key === "Escape" && openId) {
      const bm = document.getElementById("bm-search");
      if (document.activeElement === bm && bm.value) { bm.value = ""; bm.dispatchEvent(new Event("input")); e.preventDefault(); return; }
      e.preventDefault(); close(); return;
    }
    // ⌥/Alt + H/T/C/B works anywhere (even while typing in the Ask box).
    // Plain H/T/C/B works when you're not typing. e.code is used because ⌥+letter types symbols on a Mac.
    const letter = /^Key([A-Z])$/.exec(e.code)?.[1]?.toLowerCase();
    const id = letter && KEYS[letter];
    if (!id || e.metaKey || e.ctrlKey) return;
    if (e.altKey || !typing) { e.preventDefault(); open(id); }
  });

  // ---- summaries on the buttons ----
  const habitsVal = document.getElementById("rail-habits");
  const notionVal = document.getElementById("rail-notion");
  const calVal = document.getElementById("rail-calendar");

  const syncHabits = () => {
    const t = document.getElementById("habit-progress").textContent.trim();
    habitsVal.textContent = t || "Add a habit";
    habitsVal.classList.toggle("good", document.getElementById("habit-progress").classList.contains("all"));
  };
  new MutationObserver(syncHabits).observe(document.getElementById("habit-progress"), { childList: true, characterData: true, subtree: true, attributes: true });
  syncHabits();

  const syncNotion = () => {
    const c = document.querySelector("#notion .np-count");
    const placeholder = document.querySelector("#notion-frame.placeholder");
    notionVal.textContent = c?.textContent.trim() || (placeholder ? "Set up in ⚙" : "Loading…");
    notionVal.classList.toggle("good", !!c?.classList.contains("all"));
  };
  new MutationObserver(syncNotion).observe(document.getElementById("notion-frame"), { childList: true, characterData: true, subtree: true, attributes: true });
  syncNotion();

  let calEvents = null;
  const fmt = (t) => new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const syncCal = () => {
    if (!calEvents) {
      calVal.textContent = document.querySelector("#calendar-frame.placeholder") ? "Set up in ⚙" : "Loading…";
      return;
    }
    const now = Date.now();
    const endOfTomorrow = new Date(); endOfTomorrow.setHours(0, 0, 0, 0); endOfTomorrow.setDate(endOfTomorrow.getDate() + 2);
    const timed = calEvents.filter((e) => !e.allDay && e.end > now && e.start < endOfTomorrow.getTime()).sort((a, b) => a.start - b.start);
    const e = timed[0];
    if (!e) { calVal.textContent = "Nothing else today"; return; }
    const isToday = new Date(e.start).toDateString() === new Date().toDateString();
    calVal.textContent = e.start <= now ? `Now · ${e.title}` : `${isToday ? "" : "Tomorrow "}${fmt(e.start)} · ${e.title}`;
  };
  window.addEventListener("cal-events", (ev) => { calEvents = ev.detail; syncCal(); });
  new MutationObserver(syncCal).observe(document.getElementById("calendar-frame"), { attributes: true, attributeFilter: ["class"] });
  setInterval(syncCal, 60 * 1000);
  syncCal();
}
