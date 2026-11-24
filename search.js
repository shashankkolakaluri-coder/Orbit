// Dia-style "Ask anything" box. Searches with the browser's default search engine (chrome.search),
// opens URLs directly, and offers voice input where the browser supports it.

const SEARCH_ICON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
const MIC_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
const SEND_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';

function looksLikeUrl(q) {
  if (/\s/.test(q)) return null;
  if (/^https?:\/\//i.test(q)) return q;
  if (/^(localhost|(\d{1,3}\.){3}\d{1,3})(:\d+)?(\/.*)?$/i.test(q)) return "http://" + q;
  if (/^[\w-]+(\.[\w-]+)*\.[a-z]{2,}(:\d+)?(\/\S*)?$/i.test(q)) return "https://" + q;
  return null;
}

export function initSearch() {
  const form = document.getElementById("ask");
  const input = document.getElementById("ask-input");
  const mic = document.getElementById("ask-mic");
  const send = document.getElementById("ask-send");

  form.querySelector(".ask-icon").innerHTML = SEARCH_ICON;
  mic.innerHTML = MIC_ICON;
  send.innerHTML = SEND_ICON;

  const sync = () => send.classList.toggle("ready", input.value.trim().length > 0);
  input.addEventListener("input", sync);

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const q = input.value.trim();
    if (!q) return;
    const url = looksLikeUrl(q);
    if (url) { location.href = url; return; }
    try {
      await chrome.search.query({ text: q, disposition: "CURRENT_TAB" });
    } catch {
      location.href = "https://www.google.com/search?q=" + encodeURIComponent(q);
    }
  });

  // Cmd/Ctrl+K or "/" focuses the box from anywhere on the dashboard
  document.addEventListener("keydown", (e) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) || document.querySelector("dialog[open]");
    if (((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") || (e.key === "/" && !typing)) {
      e.preventDefault();
      input.focus();
      input.select();
    }
  });

  // Voice input (Web Speech API); hidden if unsupported
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { mic.hidden = true; return; }
  let rec = null;
  mic.addEventListener("click", () => {
    if (rec) { rec.stop(); return; }
    rec = new SR();
    rec.lang = navigator.language || "en-US";
    rec.interimResults = true;
    const before = input.value ? input.value.replace(/\s*$/, " ") : "";
    rec.onresult = (ev) => {
      input.value = before + [...ev.results].map((r) => r[0].transcript).join("");
      sync();
    };
    rec.onerror = (ev) => {
      if (ev.error === "not-allowed" || ev.error === "service-not-allowed") {
        input.placeholder = "Microphone blocked. Allow it in site settings to use voice.";
      } else if (ev.error === "network") {
        input.placeholder = "Voice input isn't available in this browser.";
      }
    };
    rec.onend = () => {
      mic.classList.remove("listening");
      rec = null;
      input.focus();
    };
    mic.classList.add("listening");
    rec.start();
  });

  setTimeout(() => input.focus(), 50);
}
