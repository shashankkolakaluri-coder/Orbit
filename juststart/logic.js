// Day counting and time windows. No screen or storage code here; see tests/.

export const TIMER_MS = 2 * 60 * 1000;

const pad = (n) => String(n).padStart(2, "0");
export const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const toDate = (key) => { const [y, m, d] = key.split("-").map(Number); return new Date(y, m - 1, d, 12); };
export function addDays(key, n) {
  const d = toDate(key);
  d.setDate(d.getDate() + n);
  return dayKey(d);
}
export const isActive = (habit, key) => habit.days.includes(toDate(key).getDay());

const minutes = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };
export function inWindow(habit, now) {
  const t = now.getHours() * 60 + now.getMinutes();
  return t >= minutes(habit.from) && t < minutes(habit.to);
}

// data: { habit, log: { day: "done" | "skip" | "miss" }, settled, timer: { day, start } | null }
// Finishes an expired timer, then writes "miss" for finished active days with no answer.
// Misses are written down, so changing the habit's days later doesn't rewrite history.
export function settle(data, now) {
  if (!data?.habit) return data;
  const next = { ...data, log: { ...data.log } };
  if (next.timer && now.getTime() >= next.timer.start + TIMER_MS) {
    next.log[next.timer.day] = "done";
    next.timer = null;
  }
  let last = addDays(dayKey(now), -1);
  // A timer still running across midnight keeps its day open.
  if (next.timer && next.timer.day <= last) last = addDays(next.timer.day, -1);
  let k = next.settled ? addDays(next.settled, 1) : next.habit.start;
  for (; k <= last; k = addDays(k, 1)) {
    if (isActive(next.habit, k)) next.log[k] ??= "miss";
    next.settled = k;
  }
  return next;
}

// The last 14 counted days, oldest first. Today counts only once it's done.
export function history(data, today) {
  return Object.keys(data.log)
    .filter((k) => k < today || (k === today && data.log[k] === "done"))
    .sort()
    .slice(-14)
    .map((day) => ({ day, done: data.log[day] === "done" }));
}

export function summary(days) {
  const done = days.filter((d) => d.done).length;
  if (!days.length) return "Nothing counted yet";
  if (days.length < 14) return `${done} of ${days.length} ${days.length === 1 ? "day" : "days"} so far`;
  return `${done} of the last 14 days`;
}

const VAGUE_FIRST = ["be", "exercise", "focus", "get", "improve", "learn", "practice", "practise", "review", "revise", "study", "work"];
// An action needs a visible first step: "study more" has none.
export function isVague(action) {
  const words = action.toLowerCase().replace(/[^a-z0-9' ]+/g, " ").trim().split(/\s+/).filter(Boolean);
  return words.length < 2 || VAGUE_FIRST.includes(words[0]) || ["more", "better"].includes(words.at(-1));
}

// Shown as typed, minus a repeated lead-in and a closing period.
export const clean = (text, leadIn) => text.trim().replace(leadIn, "").replace(/[.\s]+$/, "");
