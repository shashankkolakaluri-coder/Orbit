// ---- Dia browser support ----
// Dia ignores chrome_url_overrides.newtab and opens new tabs at chrome://start-page/<uuid>.
// Redirect those to the dashboard (on by default; toggle in ⚙). In Chrome this never matches.
const DASHBOARD_URL = chrome.runtime.getURL("newtab.html");

let takeover = true;
chrome.storage.local.get("config").then(({ config }) => { takeover = config?.newTabTakeover !== false; });
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.config) takeover = changes.config.newValue?.newTabTakeover !== false;
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  const url = changeInfo.url;
  if (!takeover || !url) return;
  if (url.startsWith("chrome://start-page/") || url.startsWith("dia://start-page/")) {
    chrome.tabs.update(tabId, { url: DASHBOARD_URL });
  }
});

chrome.runtime.onInstalled.addListener(() => chrome.alarms?.clearAll());
