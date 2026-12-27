// Run: node --test tests/*.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { TIMER_MS, dayKey, addDays, inWindow, settle, history, summary, isVague } from "../juststart/logic.js";

const at = (y, m, d, h = 12, min = 0) => new Date(y, m - 1, d, h, min);
const habit = { days: [0, 1, 2, 3, 4, 5, 6], from: "19:00", to: "21:00", start: "2027-01-04" }; // a Monday
const data = (over = {}) => ({ habit, log: {}, settled: null, timer: null, ...over });

test("day keys use local time and roll over at midnight", () => {
  assert.equal(dayKey(at(2027, 1, 4, 23, 59)), "2027-01-04");
  assert.equal(dayKey(at(2027, 1, 5, 0, 0)), "2027-01-05");
  assert.equal(addDays("2027-03-13", 1), "2027-03-14"); // US clock change
  assert.equal(addDays("2027-12-31", 1), "2028-01-01");
});

test("the window includes its start and excludes its end", () => {
  assert.equal(inWindow(habit, at(2027, 1, 4, 18, 59)), false);
  assert.equal(inWindow(habit, at(2027, 1, 4, 19, 0)), true);
  assert.equal(inWindow(habit, at(2027, 1, 4, 21, 0)), false);
});

test("unanswered finished days become misses, today and earlier days don't", () => {
  const out = settle(data(), at(2027, 1, 7));
  assert.deepEqual(out.log, { "2027-01-04": "miss", "2027-01-05": "miss", "2027-01-06": "miss" });
  assert.deepEqual(settle(data(), at(2027, 1, 4)).log, {});
});

test("off days are skipped, and changing days later keeps old history", () => {
  const weekdays = { ...habit, days: [1, 2, 3, 4, 5] };
  const out = settle(data({ habit: weekdays }), at(2027, 1, 12)); // Tue after a weekend
  assert.equal(Object.keys(out.log).length, 6);
  assert.equal(out.log["2027-01-09"], undefined);
  const later = settle({ ...out, habit }, at(2027, 1, 13));
  assert.equal(later.log["2027-01-09"], undefined);
  assert.equal(later.log["2027-01-12"], "miss");
});

test("the count covers 14 days, and today only once done", () => {
  let d = settle(data(), at(2027, 1, 24)); // 20 finished days
  d.log["2027-01-23"] = "done";
  assert.equal(history(d, "2027-01-24").length, 14);
  assert.equal(summary(history(d, "2027-01-24")), "1 of the last 14 days");
  d.log["2027-01-24"] = "skip";
  assert.equal(history(d, "2027-01-24").at(-1).day, "2027-01-23");
  d.log["2027-01-24"] = "done";
  assert.equal(summary(history(d, "2027-01-24")), "2 of the last 14 days");
});

test("a timer finishes on the day it started, even across midnight", () => {
  const start = at(2027, 1, 4, 23, 59).getTime();
  const running = settle(data({ timer: { day: "2027-01-04", start } }), new Date(start + TIMER_MS - 1000));
  assert.deepEqual(running.log, {});
  const over = settle(running, new Date(start + TIMER_MS));
  assert.equal(over.log["2027-01-04"], "done");
  assert.equal(over.timer, null);
});

test("vague actions are rejected", () => {
  for (const s of ["study more", "exercise", "read more", "be healthier", "work on essay"]) assert.equal(isVague(s), true, s);
  for (const s of ["open the notebook", "fill one glass"]) assert.equal(isVague(s), false, s);
});
