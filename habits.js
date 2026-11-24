// Atoms-style habits: colored circles you press-and-hold to complete, a burst of shapes on completion,
// identity framing ("a vote for becoming ___"), daily goals (e.g. 2x/day), and "never miss twice" streaks.

// Electric blue / warm orange first, then companions that sit well on the midnight background.
export const HABIT_COLORS = ["#ff7a1a", "#6fa8ff", "#5fd4ff", "#ffb066", "#b9a6ff", "#dfe6ff", "#86efac", "#ff8f8f"];
// Earlier default palettes, mapped to the current one by position.
export const OLD_HABIT_COLORS = [
  ["#7c9cff", "#4ade80", "#facc15", "#f87171", "#c084fc", "#38bdf8", "#fb923c", "#f472b6"],
  ["#8fd3ea", "#f6e05e", "#5fb8d9", "#fde68a", "#a5b4fc", "#cfeaf4", "#86efac", "#fca5a5"],
  ["#6fa8ff", "#ff9b5e", "#5fd4ff", "#ffc8a8", "#b9a6ff", "#dfe6ff", "#86efac", "#ff8f8f"],
  ["#ffbe55", "#6fa8ff", "#8fd8ff", "#efdfbd", "#b9a6ff", "#dfe6ff", "#86efac", "#ff8f8f"],
];
const HOLD_MS = 650;
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function dayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }

// habitLog: { "YYYY-MM-DD": { habitId: count } }. Older versions stored arrays of ids.
export function migrateLog(log) {
  const out = {};
  for (const [k, v] of Object.entries(log || {})) {
    out[k] = Array.isArray(v) ? Object.fromEntries(v.map((id) => [id, 1])) : v;
  }
  return out;
}

export function initHabits({ getState, save }) {
  const list = document.getElementById("habit-list");
  const progress = document.getElementById("habit-progress");
  const toast = document.getElementById("habit-toast");
  const panel = document.getElementById("habits");
  const dlg = document.getElementById("habit-dialog");
  const form = document.getElementById("habit-dialog-form");
  let editingId = null;
  const field = (n) => form.elements.namedItem(n);

  const count = (h, k) => getState().habitLog[k]?.[h.id] || 0;
  const done = (h, k) => count(h, k) >= (h.goal || 1);

  // Never miss twice: a single missed day doesn't break the streak; two in a row does.
  function streak(h) {
    const created = h.created || "0000-00-00";
    let d = new Date();
    if (!done(h, dayKey(d))) d = addDays(d, -1); // today still pending
    let n = 0, misses = 0;
    for (let i = 0; i < 3650 && dayKey(d) >= created; i++, d = addDays(d, -1)) {
      if (done(h, dayKey(d))) { n++; misses = 0; }
      else if (++misses >= 2) break;
    }
    return n;
  }

  function status(h) {
    const today = dayKey();
    const yest = dayKey(addDays(new Date(), -1));
    if (done(h, today)) return { text: `🔥 ${streak(h)}`, cls: "good" };
    if ((h.created || "") < yest && !done(h, yest)) {
      const dby = dayKey(addDays(new Date(), -2));
      return (h.created || "") <= dby && !done(h, dby)
        ? { text: "Fresh start today", cls: "" }
        : { text: "Don't miss twice", cls: "warn" };
    }
    const s = streak(h);
    return { text: s ? `🔥 ${s}` : "Start today", cls: "" };
  }

  function ringSvg(h, c) {
    const goal = h.goal || 1;
    const R = 34, C = 2 * Math.PI * R;
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 80 80");
    svg.classList.add("atom-svg");
    const gap = goal > 1 ? 4 : 0;
    const seg = C / goal;
    for (let i = 0; i < goal; i++) {
      const arc = document.createElementNS(ns, "circle");
      arc.setAttribute("cx", 40); arc.setAttribute("cy", 40); arc.setAttribute("r", R);
      arc.setAttribute("class", "atom-seg" + (i < c ? " on" : ""));
      arc.setAttribute("stroke-dasharray", `${seg - gap} ${C - seg + gap}`);
      arc.setAttribute("stroke-dashoffset", String(-i * seg));
      arc.setAttribute("transform", "rotate(-90 40 40)");
      svg.append(arc);
    }
    return svg;
  }

  function burst(originEl, color) {
    if (reduceMotion) return;
    const pr = panel.getBoundingClientRect();
    const r = originEl.getBoundingClientRect();
    const cx = r.left + r.width / 2 - pr.left;
    const cy = r.top + r.height / 2 - pr.top;
    const shapes = ["circle", "square", "triangle", "ring"];
    for (let i = 0; i < 22; i++) {
      const p = document.createElement("span");
      p.className = "atom-particle " + shapes[i % shapes.length];
      p.style.setProperty("--c", color);
      const size = 6 + Math.random() * 10;
      p.style.width = p.style.height = size + "px";
      p.style.left = cx - size / 2 + "px";
      p.style.top = cy - size / 2 + "px";
      panel.append(p);
      const ang = Math.random() * Math.PI * 2;
      const dist = 60 + Math.random() * 160;
      p.animate(
        [
          { transform: "translate(0,0) scale(.4) rotate(0deg)", opacity: 1 },
          { transform: `translate(${Math.cos(ang) * dist}px, ${Math.sin(ang) * dist}px) scale(1) rotate(${Math.random() * 360}deg)`, opacity: 0 },
        ],
        { duration: 700 + Math.random() * 500, easing: "cubic-bezier(.2,.7,.3,1)" }
      ).onfinish = () => p.remove();
    }
  }

  let toastTimer;
  function showToast(text) {
    toast.textContent = text;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2200);
  }

  function commit(h, delta) {
    const state = getState();
    const k = dayKey();
    const day = { ...(state.habitLog[k] || {}) };
    const goal = h.goal || 1;
    day[h.id] = Math.max(0, Math.min(goal, (day[h.id] || 0) + delta));
    if (!day[h.id]) delete day[h.id];
    state.habitLog[k] = day;
    if (!Object.keys(day).length) delete state.habitLog[k];
    save(["habitLog"]);
  }

  function attachHold(btn, h, tile) {
    let start = 0, raf = 0, holding = false;
    const set = (p) => tile.style.setProperty("--p", p.toFixed(3));
    const finish = () => {
      const wasDone = done(h, dayKey());
      if (wasDone) {
        commit(h, -(h.goal || 1)); // hold on a finished habit = undo today
        showToast(`Undid ${h.name} for today`);
      } else {
        commit(h, +1);
        burst(btn, h.color);
        const nowDone = done(h, dayKey());
        showToast(nowDone
          ? (h.identity ? `+1 vote for becoming ${h.identity}` : `${h.name} done`)
          : `${count(h, dayKey())}/${h.goal} — keep going`);
        tile.classList.add("pop");
        setTimeout(() => tile.classList.remove("pop"), 400);
      }
      render();
    };
    const tick = () => {
      const p = Math.min(1, (performance.now() - start) / HOLD_MS);
      set(p);
      if (p >= 1) { holding = false; finish(); return; }
      raf = requestAnimationFrame(tick);
    };
    const down = (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      e.preventDefault();
      holding = true;
      start = performance.now();
      tile.classList.add("holding");
      raf = requestAnimationFrame(tick);
    };
    const up = () => {
      if (!holding) return;
      holding = false;
      cancelAnimationFrame(raf);
      tile.classList.remove("holding");
      tile.style.setProperty("--p", 0);
    };
    btn.addEventListener("pointerdown", down);
    btn.addEventListener("pointerup", up);
    btn.addEventListener("pointerleave", up);
    btn.addEventListener("pointercancel", up);
    btn.addEventListener("keydown", (e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat && !holding) down(e); });
    btn.addEventListener("keyup", (e) => { if (e.key === " " || e.key === "Enter") up(); });
    btn.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  function weekDots(h) {
    const wrap = document.createElement("div");
    wrap.className = "atom-week";
    for (let i = 6; i >= 0; i--) {
      const d = addDays(new Date(), -i);
      const k = dayKey(d);
      const dot = document.createElement("span");
      const c = count(h, k);
      dot.className = "wk" + (done(h, k) ? " on" : c ? " part" : "") + (i === 0 ? " today" : "");
      dot.title = `${d.toLocaleDateString([], { weekday: "short" })}: ${c}/${h.goal || 1}`;
      wrap.append(dot);
    }
    return wrap;
  }

  function render() {
    const habits = getState().habits;
    const today = dayKey();
    list.replaceChildren();

    if (!habits.length) {
      const empty = document.createElement("button");
      empty.className = "atom-empty";
      empty.textContent = "+ Create your first habit";
      empty.addEventListener("click", () => openDialog());
      list.append(empty);
    }

    for (const h of habits) {
      const c = count(h, today);
      const isDone = done(h, today);
      const tile = document.createElement("div");
      tile.className = "atom" + (isDone ? " done" : "") + (c && !isDone ? " partial" : "");
      tile.style.setProperty("--c", h.color);
      tile.style.setProperty("--p", 0);

      const btn = document.createElement("button");
      btn.className = "atom-btn";
      btn.title = (isDone ? "Hold to undo" : "Hold to complete") + (h.identity ? `\nI'm becoming ${h.identity}` : "");
      const disc = document.createElement("span");
      disc.className = "atom-disc";
      const icon = document.createElement("span");
      icon.className = "atom-icon";
      icon.textContent = h.emoji || h.name.slice(0, 1).toUpperCase();
      btn.append(ringSvg(h, c), disc, icon);
      attachHold(btn, h, tile);

      const name = document.createElement("div");
      name.className = "atom-name";
      name.textContent = h.name;
      name.title = h.name;

      const st = status(h);
      const sub = document.createElement("div");
      sub.className = "atom-sub " + st.cls;
      sub.textContent = (h.goal > 1 && !isDone ? `${c}/${h.goal} · ` : "") + st.text;

      const edit = document.createElement("button");
      edit.className = "atom-edit";
      edit.title = "Edit habit";
      edit.textContent = "⋯";
      edit.addEventListener("click", () => openDialog(h));

      tile.append(edit, btn, name, sub, weekDots(h));
      list.append(tile);
    }

    const doneCount = habits.filter((h) => done(h, today)).length;
    progress.textContent = habits.length ? `${doneCount}/${habits.length} today` : "";
    progress.classList.toggle("all", habits.length > 0 && doneCount === habits.length);
  }


  // ---------- add / edit dialog ----------
  const swatches = form.querySelector(".swatches");
  for (const col of HABIT_COLORS) {
    const s = document.createElement("label");
    s.className = "swatch";
    s.style.setProperty("--c", col);
    const r = document.createElement("input");
    r.type = "radio"; r.name = "color"; r.value = col;
    s.append(r);
    swatches.append(s);
  }

  function openDialog(h = null) {
    editingId = h?.id || null;
    form.querySelector("h2").textContent = h ? "Edit habit" : "New habit";
    field("habitName").value = h?.name || "";
    field("identity").value = h?.identity || "";
    field("emoji").value = h?.emoji || "";
    field("goal").value = h?.goal || 1;
    const used = getState().habits.map((x) => x.color);
    const color = h?.color || HABIT_COLORS.find((c) => !used.includes(c)) || HABIT_COLORS[0];
    form.querySelectorAll('input[name="color"]').forEach((r) => (r.checked = r.value === color));
    document.getElementById("habit-delete").hidden = !h;
    dlg.showModal();
    field("habitName").focus();
  }

  document.getElementById("habit-add").addEventListener("click", () => openDialog());
  document.getElementById("habit-cancel").addEventListener("click", () => dlg.close());

  document.getElementById("habit-delete").addEventListener("click", () => {
    const state = getState();
    const h = state.habits.find((x) => x.id === editingId);
    if (!h || !confirm(`Delete "${h.name}" and its history?`)) return;
    state.habits = state.habits.filter((x) => x.id !== h.id);
    for (const k of Object.keys(state.habitLog)) {
      delete state.habitLog[k][h.id];
      if (!Object.keys(state.habitLog[k]).length) delete state.habitLog[k];
    }
    save(["habits", "habitLog"]);
    dlg.close();
    render();
  });

  form.addEventListener("submit", (e) => {
    const name = field("habitName").value.trim();
    if (!name) { e.preventDefault(); return; }
    const state = getState();
    const data = {
      name,
      identity: field("identity").value.trim().replace(/^(a|an)\s+/i, (m) => m.toLowerCase()),
      emoji: [...field("emoji").value.trim()].slice(0, 2).join(""),
      color: form.querySelector('input[name="color"]:checked')?.value || HABIT_COLORS[0],
      goal: Math.max(1, Math.min(10, parseInt(field("goal").value, 10) || 1)),
    };
    if (editingId) {
      const h = state.habits.find((x) => x.id === editingId);
      Object.assign(h, data);
    } else {
      state.habits.push({ id: crypto.randomUUID(), created: dayKey(), ...data });
    }
    save(["habits"]);
    render();
  });

  return { render };
}
