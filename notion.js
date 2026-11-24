// Native Notion page view via the official API (api.notion.com).
// Notion's app refuses to load inside an iframe, so we fetch the page's blocks and render them.
// Supports: paragraphs, headings, to-dos (checkable), bullets, numbered lists, quotes, callouts,
// dividers, toggles (summary only). Unsupported block types show a small placeholder.

const API = "https://api.notion.com/v1";
const VERSION = "2022-06-28";
const CACHE_KEY = "notionCache";

export function pageIdFromUrl(url) {
  const m = (url || "").replace(/-/g, "").match(/([0-9a-f]{32})(?:[?#]|$)/i);
  return m ? m[1] : null;
}

async function api(token, path, opts = {}) {
  const res = await fetch(API + path, {
    ...opts,
    headers: {
      Authorization: `Bearer ${token}`,
      "Notion-Version": VERSION,
      "Content-Type": "application/json",
    },
  });
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try { msg = (await res.json()).message || msg; } catch {}
    if (res.status === 401) msg = "Token rejected. Check the integration token in ⚙.";
    if (res.status === 404) msg = "Page not found. Share the page with your integration (••• → Connections).";
    throw new Error(msg);
  }
  return res.json();
}

async function fetchTitle(token, pageId) {
  try {
    const page = await api(token, `/pages/${pageId}`);
    const prop = Object.values(page.properties || {}).find((p) => p.type === "title");
    return prop?.title?.map((t) => t.plain_text).join("") || "";
  } catch { return ""; }
}

async function fetchBlocks(token, pageId) {
  const blocks = [];
  let cursor;
  do {
    const q = `?page_size=100${cursor ? `&start_cursor=${cursor}` : ""}`;
    const data = await api(token, `/blocks/${pageId}/children${q}`);
    blocks.push(...data.results);
    cursor = data.has_more ? data.next_cursor : null;
  } while (cursor);
  return blocks;
}

function richText(arr = []) {
  const frag = document.createDocumentFragment();
  for (const t of arr) {
    let node = document.createTextNode(t.plain_text);
    const a = t.annotations || {};
    const wrap = (tag) => { const el = document.createElement(tag); el.append(node); node = el; };
    if (a.code) wrap("code");
    if (a.bold) wrap("strong");
    if (a.italic) wrap("em");
    if (a.strikethrough) wrap("s");
    if (a.underline) wrap("u");
    if (t.href) {
      const link = document.createElement("a");
      link.href = t.href;
      link.target = "_blank";
      link.append(node);
      node = link;
    }
    frag.append(node);
  }
  return frag;
}

function renderBlocks(blocks, token, onToggle) {
  const root = document.createElement("div");
  root.className = "nt-page";
  let list = null;
  let listType = null;

  for (const b of blocks) {
    const type = b.type;
    const data = b[type] || {};
    const isList = type === "bulleted_list_item" || type === "numbered_list_item";
    if (!isList) { list = null; listType = null; }

    let el;
    switch (type) {
      case "heading_1": case "heading_2": case "heading_3":
        el = document.createElement("h" + (Number(type.slice(-1)) + 2));
        el.className = "nt-h";
        el.append(Object.assign(document.createElement("span"), { className: "np-star", innerHTML: SPARKLE }));
        el.append(richText(data.rich_text));
        break;
      case "paragraph":
        el = document.createElement("p");
        el.className = "nt-p";
        if (!data.rich_text?.length) el.classList.add("empty");
        el.append(richText(data.rich_text));
        break;
      case "to_do": {
        el = document.createElement("label");
        el.className = "nt-todo" + (data.checked ? " done" : "");
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.checked = !!data.checked;
        cb.addEventListener("change", () => onToggle(b.id, cb.checked, el, cb));
        const span = document.createElement("span");
        span.append(richText(data.rich_text));
        el.append(cb, span);
        break;
      }
      case "bulleted_list_item":
      case "numbered_list_item": {
        const tag = type === "bulleted_list_item" ? "ul" : "ol";
        if (!list || listType !== tag) {
          list = document.createElement(tag);
          list.className = "nt-list";
          listType = tag;
          root.append(list);
        }
        const li = document.createElement("li");
        li.append(richText(data.rich_text));
        list.append(li);
        continue;
      }
      case "quote":
        el = document.createElement("blockquote");
        el.className = "nt-quote";
        el.append(richText(data.rich_text));
        break;
      case "callout":
        el = document.createElement("div");
        el.className = "nt-callout";
        if (data.icon?.emoji) el.append(data.icon.emoji + " ");
        el.append(richText(data.rich_text));
        break;
      case "toggle":
        el = document.createElement("div");
        el.className = "nt-p";
        el.append("▸ ", richText(data.rich_text));
        break;
      case "divider":
        el = document.createElement("hr");
        el.className = "nt-hr";
        break;
      default:
        el = document.createElement("div");
        el.className = "nt-unsupported";
        el.textContent = `[${type.replace(/_/g, " ")}]`;
    }
    root.append(el);
  }
  return root;
}

// ---------- notepad look ----------
const SPARKLE = '<svg viewBox="0 0 24 24"><path d="M12 0c.8 6.4 4.8 10.6 12 12-7.2 1.4-11.2 5.6-12 12-.8-6.4-4.8-10.6-12-12C7.2 10.6 11.2 6.4 12 0z"/></svg>';
const CLOUD = '<svg viewBox="0 0 120 64"><path class="c" d="M22 60a20 20 0 0 1-3-39.8A24 24 0 0 1 60 10a20 20 0 0 1 34 9 21 21 0 0 1 4 41z"/><path class="s" d="M44 44c-6 0-9-7-4-11 5-3 10 1 8 6M78 40c-5 1-8-5-4-8 4-2 8 1 6 5"/></svg>';

function decorations() {
  const d = document.createElement("div");
  d.className = "np-deco";
  const items = [
    ["cloud", "top:-14px;right:-18px;width:120px"],
    ["cloud", "bottom:-16px;left:-22px;width:110px"],
    ["cloud", "top:46%;right:-46px;width:80px;opacity:.7"],
    ["sparkle", "top:14px;left:12px;width:14px"],
    ["sparkle", "top:58px;right:22px;width:10px"],
    ["sparkle", "top:38%;left:6px;width:9px"],
    ["sparkle", "bottom:70px;right:12px;width:14px"],
    ["sparkle", "bottom:22px;left:44%;width:10px"],
  ];
  for (const [kind, style] of items) {
    const span = document.createElement("span");
    span.className = "np-" + kind;
    span.setAttribute("style", style);
    span.innerHTML = kind === "cloud" ? CLOUD : SPARKLE;
    d.append(span);
  }
  return d;
}

function notepad(title, page) {
  const np = document.createElement("div");
  np.className = "np";
  const head = document.createElement("div");
  head.className = "np-head";
  const t = document.createElement("div");
  t.className = "np-title";
  t.textContent = title || "My Tasks";
  const count = document.createElement("div");
  count.className = "np-count";
  head.append(t, count);
  np.append(decorations(), head, page);
  updateCount(np);
  return np;
}

function updateCount(root) {
  const np = root.closest?.(".np") || root.querySelector?.(".np") || root;
  const boxes = np.querySelectorAll(".nt-todo input");
  const done = [...boxes].filter((b) => b.checked).length;
  const c = np.querySelector(".np-count");
  if (c) {
    c.textContent = boxes.length ? `${done}/${boxes.length} done` : "";
    c.classList.toggle("all", boxes.length > 0 && done === boxes.length);
  }
}

export async function renderNativeNotion(wrap, { token, url }, { force = false } = {}) {
  const pageId = pageIdFromUrl(url);
  wrap.className = "frame-wrap native nt-wrap";
  if (!pageId) {
    wrap.className = "frame-wrap placeholder";
    wrap.replaceChildren("Couldn't find a page ID in the Notion URL in ⚙.");
    return;
  }

  const { [CACHE_KEY]: cache } = await chrome.storage.local.get(CACHE_KEY);
  const onToggle = async (blockId, checked, el, cb) => {
    el.classList.toggle("done", checked);
    updateCount(el);
    try {
      await api(token, `/blocks/${blockId}`, { method: "PATCH", body: JSON.stringify({ to_do: { checked } }) });
      const { [CACHE_KEY]: latest } = await chrome.storage.local.get(CACHE_KEY);
      if (latest?.pageId === pageId) {
        const blk = latest.blocks.find((x) => x.id === blockId);
        if (blk) blk.to_do.checked = checked;
        await chrome.storage.local.set({ [CACHE_KEY]: latest });
      }
    } catch (err) {
      cb.checked = !checked;
      el.classList.toggle("done", !checked);
      updateCount(el);
      alert(`Couldn't update Notion: ${err.message}`);
    }
  };

  // Show cached copy instantly, then refresh.
  wrap.closest(".panel")?.classList.add("paper");
  if (cache?.pageId === pageId && !wrap.querySelector(".nt-page")) {
    wrap.replaceChildren(notepad(cache.title, renderBlocks(cache.blocks, token, onToggle)));
  } else if (!wrap.querySelector(".nt-page")) {
    wrap.replaceChildren(Object.assign(document.createElement("div"), { className: "cal-status", textContent: "Loading Notion…" }));
  }
  if (!force && cache?.pageId === pageId && Date.now() - cache.fetchedAt < 60 * 1000) return;

  try {
    const [blocks, title] = await Promise.all([fetchBlocks(token, pageId), fetchTitle(token, pageId)]);
    await chrome.storage.local.set({ [CACHE_KEY]: { pageId, fetchedAt: Date.now(), blocks, title } });
    const scroll = wrap.querySelector(".nt-page")?.scrollTop ?? 0;
    const page = renderBlocks(blocks, token, onToggle);
    wrap.replaceChildren(notepad(title, page));
    page.scrollTop = scroll;
  } catch (err) {
    const msg = Object.assign(document.createElement("div"), { className: "cal-error", textContent: err.message });
    if (wrap.querySelector(".nt-page")) wrap.append(msg);
    else {
      wrap.closest(".panel")?.classList.remove("paper");
      wrap.className = "frame-wrap placeholder";
      wrap.replaceChildren(err.message);
    }
  }
}
