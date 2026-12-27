// Lets the new tab page run as an ordinary website. In the extension this does nothing.
(() => {
  if (globalThis.chrome?.storage) return;
  document.documentElement.classList.add("web");

  const PREFIX = "orbit:";
  const listeners = [];
  const read = (key) => {
    const raw = localStorage.getItem(PREFIX + key);
    return raw === null ? undefined : JSON.parse(raw);
  };
  const emit = (changes) => listeners.forEach((fn) => fn(changes, "local"));

  const local = {
    async get(keys) {
      const list = typeof keys === "string" ? [keys] : keys;
      return Object.fromEntries(list.map((k) => [k, read(k)]).filter(([, v]) => v !== undefined));
    },
    async set(items) {
      const changes = {};
      for (const [k, v] of Object.entries(items)) {
        changes[k] = { oldValue: read(k), newValue: v };
        localStorage.setItem(PREFIX + k, JSON.stringify(v));
      }
      emit(changes);
    },
    async remove(key) { localStorage.removeItem(PREFIX + key); },
  };

  // Other tabs of the same site.
  addEventListener("storage", (e) => {
    if (!e.key?.startsWith(PREFIX)) return;
    emit({ [e.key.slice(PREFIX.length)]: { newValue: e.newValue === null ? undefined : JSON.parse(e.newValue) } });
  });

  globalThis.chrome = Object.assign(globalThis.chrome || {}, {
    storage: { local, onChanged: { addListener: (fn) => listeners.push(fn) } },
    runtime: { getManifest: () => ({ version: "web" }), getURL: (path) => path },
  });

  // Browsers block direct calls to Notion and Google Calendar from a website, so these go through api/.
  const realFetch = globalThis.fetch.bind(globalThis);
  globalThis.fetch = (input, opts = {}) => {
    const url = String(input);
    if (url.startsWith("https://api.notion.com/v1/")) {
      return realFetch("/api/notion?path=" + encodeURIComponent(url.slice("https://api.notion.com/v1".length)), opts);
    }
    if (url.startsWith("https://calendar.google.com/calendar/ical/")) {
      // In a header, not the address: the secret link would otherwise show up in server logs.
      return realFetch("/api/ical", { cache: "no-store", headers: { "x-ical-url": url } });
    }
    return realFetch(input, opts);
  };
})();
