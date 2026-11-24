// Apple Shortcuts buttons under the search box.
// Each button is a shortcuts://run-shortcut link, which macOS hands to the Shortcuts app.

const KEY = "appShortcuts";

const runUrl = (name) => `shortcuts://run-shortcut?name=${encodeURIComponent(name)}`;

export async function initShortcuts() {
  const dock = document.getElementById("dock");
  const toast = document.getElementById("dock-toast");
  const dlg = document.getElementById("sc-dialog");
  const form = document.getElementById("sc-form");
  const field = (n) => form.elements.namedItem(n);
  let items = (await chrome.storage.local.get(KEY))[KEY] || [];
  let editingId = null;
  let toastTimer;

  const save = () => chrome.storage.local.set({ [KEY]: items });

  function showToast(text) {
    toast.textContent = text;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
  }

  function render() {
    dock.replaceChildren();
    for (const sc of items) {
      const wrap = document.createElement("span");
      wrap.className = "sc";
      const a = document.createElement("a");
      a.className = "sc-btn";
      a.href = runUrl(sc.name);
      a.title = `Run “${sc.name}” in Shortcuts`;
      if (sc.emoji) a.append(Object.assign(document.createElement("span"), { className: "sc-emoji", textContent: sc.emoji }));
      a.append(Object.assign(document.createElement("span"), { className: "sc-name", textContent: sc.name }));
      a.addEventListener("click", () => showToast(`Running “${sc.name}”…`));
      const edit = document.createElement("button");
      edit.className = "sc-edit";
      edit.title = "Edit";
      edit.textContent = "✎";
      edit.addEventListener("click", (e) => { e.preventDefault(); openDialog(sc); });
      wrap.append(a, edit);
      dock.append(wrap);
    }
    const add = document.createElement("button");
    add.className = "sc-add";
    add.title = "Add an Apple Shortcut";
    add.textContent = items.length ? "+" : "+ Add an Apple Shortcut";
    add.addEventListener("click", () => openDialog());
    dock.append(add);
  }

  function openDialog(sc = null) {
    editingId = sc?.id || null;
    form.querySelector("h2").textContent = sc ? "Edit shortcut" : "Add a shortcut";
    field("scName").value = sc?.name || "";
    field("scEmoji").value = sc?.emoji || "";
    document.getElementById("sc-delete").hidden = !sc;
    dlg.showModal();
    field("scName").focus();
  }

  document.getElementById("sc-cancel").addEventListener("click", () => dlg.close());
  document.getElementById("sc-delete").addEventListener("click", () => {
    items = items.filter((x) => x.id !== editingId);
    save(); render(); dlg.close();
  });
  form.addEventListener("submit", (e) => {
    const name = field("scName").value.trim();
    if (!name) { e.preventDefault(); return; }
    const emoji = [...field("scEmoji").value.trim()].slice(0, 2).join("");
    if (editingId) Object.assign(items.find((x) => x.id === editingId), { name, emoji });
    else items.push({ id: crypto.randomUUID(), name, emoji });
    save(); render();
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes[KEY]) { items = changes[KEY].newValue || []; render(); }
  });

  render();
}
