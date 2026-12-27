// First-visit walkthrough for the website. The extension never shows it.
const STEPS = [
  ["What this is", ["Orbit is a start page built around one small habit, with your tasks and calendar a click away.", "This short tour takes four screens."]],
  ["Just Start", ["Pick one habit and tie it to something you already do. During its time window the page shows one action: start a two-minute timer, say you did it, or say not today.", "Squares count the last 14 days. A missed day costs one square. There are no streaks."]],
  ["Getting around", ["Orbit (or Esc) leaves the habit screen. The line at the top of the page brings it back.", "The buttons on the left open Tasks (⌥T) and Calendar (⌥C). The search box is ⌘K. On Windows, use Alt and Ctrl.", "••• on the habit screen edits the habit. ⚙ connects Notion and Google Calendar."]],
  ["Your data", ["Everything is saved in this browser only. Clearing site data erases it, so use ⚙ → Back up.", "Open this page yourself each day, or set it as your home page. A website can't take over new tabs."]],
];

async function intro(replay = false) {
  if (!document.documentElement.classList.contains("web")) return;
  if (!replay && (await chrome.storage.local.get("introSeen")).introSeen) return;

  const dlg = document.createElement("dialog");
  dlg.id = "intro";
  const count = document.createElement("small");
  const title = document.createElement("h2");
  const body = document.createElement("div");
  const actions = document.createElement("div");
  actions.className = "actions";
  const button = (label, onclick, cls = "") => {
    const b = Object.assign(document.createElement("button"), { type: "button", textContent: label, className: cls });
    b.addEventListener("click", onclick);
    return b;
  };

  let step = 0;
  const skip = button("Skip, I know how it works", () => dlg.close());
  const back = button("Back", () => show(step - 1));
  const next = button("Next", () => (step === STEPS.length - 1 ? dlg.close() : show(step + 1)), "primary");
  const spacer = document.createElement("span");
  spacer.style.flex = "1";

  function show(i) {
    step = i;
    const [heading, lines] = STEPS[i];
    count.textContent = `${i + 1} of ${STEPS.length}`;
    title.textContent = heading;
    body.replaceChildren(...lines.map((text) => Object.assign(document.createElement("p"), { textContent: text })));
    back.hidden = i === 0;
    skip.textContent = i === 0 ? "Skip, I know how it works" : "Skip";
    next.textContent = i === STEPS.length - 1 ? "Done" : "Next";
  }

  const box = document.createElement("div");
  box.append(count, title, body, actions);
  actions.append(skip, spacer, back, next);
  dlg.append(box);
  dlg.setAttribute("aria-label", "Introduction");
  // Skip, Done and Esc all count as seen.
  dlg.addEventListener("close", () => { chrome.storage.local.set({ introSeen: true }); dlg.remove(); });
  document.body.append(dlg);
  show(0);
  dlg.showModal();
  next.focus();
}

document.getElementById("intro-replay")?.addEventListener("click", () => {
  document.getElementById("settings").close();
  intro(true);
});
intro();
