import { settle } from "./logic.js";

export const KEY = "justStart";

// Read, settle, change, write. Reading fresh each time keeps several open tabs from overwriting each other.
export async function update(change) {
  const stored = (await chrome.storage.local.get(KEY))[KEY];
  let data = settle(stored ?? { habit: null, log: {}, settled: null, timer: null }, new Date());
  if (change) data = change(data) ?? data;
  if (data.habit && JSON.stringify(data) !== JSON.stringify(stored)) await chrome.storage.local.set({ [KEY]: data });
  return data;
}
