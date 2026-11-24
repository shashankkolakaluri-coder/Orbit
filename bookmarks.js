// Bookmarks box: browse folders (bookmarks bar first), search everything, open with a click.

const FOLDER_ICON = '<svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>';

function favicon(url) {
  return chrome.runtime.getURL(`/_favicon/?pageUrl=${encodeURIComponent(url)}&size=32`);
}
function host(url) {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; }
}
const isOpenable = (url) => /^(https?|file|chrome|dia|edge):/i.test(url || "");

export function initBookmarks() {
  const grid = document.getElementById("bm-grid");
  const crumbs = document.getElementById("bm-crumbs");
  const search = document.getElementById("bm-search");
  const railVal = document.getElementById("rail-bookmarks");

  if (!chrome.bookmarks) {
    grid.replaceChildren(Object.assign(document.createElement("div"), { className: "bm-empty", textContent: "This browser doesn't let extensions read bookmarks." }));
    railVal.textContent = "Unavailable";
    return;
  }

  let root = null;      // virtual top level
  let path = [];        // stack of folder nodes being browsed

  function tile(node) {
    if (node.url) {
      const a = document.createElement("a");
      a.className = "bm";
      a.href = node.url;
      a.title = `${node.title || node.url}\n${node.url}`;
      const ico = document.createElement("span");
      ico.className = "bm-ico";
      const img = document.createElement("img");
      img.src = favicon(node.url);
      img.alt = "";
      img.onerror = () => { ico.textContent = (node.title || host(node.url) || "?").trim().charAt(0).toUpperCase(); img.remove(); };
      ico.append(img);
      const txt = document.createElement("span");
      txt.className = "bm-txt";
      txt.append(
        Object.assign(document.createElement("span"), { className: "bm-title", textContent: node.title || host(node.url) || node.url }),
        Object.assign(document.createElement("span"), { className: "bm-host", textContent: host(node.url) }),
      );
      a.append(ico, txt);
      if (!isOpenable(node.url)) {
        a.addEventListener("click", (e) => { e.preventDefault(); navigator.clipboard?.writeText(node.url); a.classList.add("copied"); });
        a.title += "\n(Bookmarklets can't run from here; click copies it.)";
      }
      return a;
    }
    const b = document.createElement("button");
    b.className = "bm bm-folder";
    const count = (node.children || []).length;
    b.innerHTML = `<span class="bm-ico">${FOLDER_ICON}</span>`;
    const txt = document.createElement("span");
    txt.className = "bm-txt";
    txt.append(
      Object.assign(document.createElement("span"), { className: "bm-title", textContent: node.title || "Folder" }),
      Object.assign(document.createElement("span"), { className: "bm-host", textContent: `${count} item${count === 1 ? "" : "s"}` }),
    );
    b.append(txt);
    b.addEventListener("click", () => { path.push(node); render(); });
    return b;
  }

  function renderCrumbs() {
    crumbs.replaceChildren();
    const parts = [{ title: "Bookmarks", depth: 0 }, ...path.map((n, i) => ({ title: n.title || "Folder", depth: i + 1 }))];
    parts.forEach((p, i) => {
      if (i) crumbs.append(Object.assign(document.createElement("span"), { className: "bm-sep", textContent: "›" }));
      const c = document.createElement("button");
      c.className = "bm-crumb" + (i === parts.length - 1 ? " current" : "");
      c.textContent = p.title;
      c.addEventListener("click", () => { path = path.slice(0, p.depth); render(); });
      crumbs.append(c);
    });
  }

  function render() {
    if (search.value.trim()) return runSearch();
    crumbs.hidden = false;
    renderCrumbs();
    const folder = path.length ? path[path.length - 1] : root;
    const kids = folder?.children || [];
    grid.replaceChildren(...kids.map(tile));
    if (!kids.length) {
      grid.append(Object.assign(document.createElement("div"), { className: "bm-empty", textContent: path.length ? "This folder is empty." : "No bookmarks yet. Press ⌘D on any page to add one." }));
    }
  }

  let searchTimer;
  async function runSearch() {
    const q = search.value.trim();
    crumbs.hidden = true;
    const results = (await chrome.bookmarks.search(q)).filter((n) => n.url).slice(0, 80);
    grid.replaceChildren(...results.map(tile));
    if (!results.length) grid.append(Object.assign(document.createElement("div"), { className: "bm-empty", textContent: `No bookmarks match “${q}”.` }));
  }
  search.addEventListener("input", () => { clearTimeout(searchTimer); searchTimer = setTimeout(render, 120); });
  search.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      const first = grid.querySelector("a.bm");
      if (first) (e.metaKey || e.ctrlKey) ? window.open(first.href, "_blank") : (location.href = first.href);
    }
  });

  async function load() {
    const [tree] = await chrome.bookmarks.getTree();
    const tops = tree.children || [];
    // Virtual top level: the bookmarks bar's contents, then other top-level folders that have something in them.
    const bar = tops[0];
    const others = tops.slice(1).filter((f) => (f.children || []).length);
    root = { title: "Bookmarks", children: [...(bar?.children || []), ...others] };
    // Re-resolve the open path against fresh data (by id)
    const byId = new Map();
    (function walk(n) { byId.set(n.id, n); (n.children || []).forEach(walk); })(tree);
    path = path.map((n) => byId.get(n.id)).filter(Boolean);
    let total = 0;
    (function count(n) { if (n.url) total++; (n.children || []).forEach(count); })(tree);
    railVal.textContent = total ? `${total} saved` : "None yet";
    render();
  }

  for (const ev of ["onCreated", "onRemoved", "onChanged", "onMoved", "onChildrenReordered", "onImportEnded"]) {
    chrome.bookmarks[ev]?.addListener(() => load());
  }
  load();

  return { focusSearch: () => setTimeout(() => search.focus(), 30) };
}
