# 🪐 Orbit

**Orbit turns every new tab into a personal command center: your Notion tasks, Google Calendar, one habit to start and bookmarks at a glance, so a moment of distraction becomes a moment of focus.**

Orbit is a Chrome / Chromium browser extension (works in Chrome and the Dia browser) that replaces the new tab page with a clock, a search bar and a spinning Saturn, plus side buttons that open:

| | |
|---|---|
| **Just Start** | One habit, shown in its time window: a two-minute timer and the last 14 days. No streaks |
| **Tasks** | Your Notion page drawn as a notepad. Checking a box updates Notion instantly |
| **Calendar** | Live 3-day or 30-day view of Google Calendar (recurring events and time zones handled) |
| **Bookmarks** | Browse folders, search everything, open with a click |
| **Shortcuts** | One-click buttons that run Apple Shortcuts (macOS) |

Keyboard: `⌥T` tasks · `⌥C` calendar · `⌥B` bookmarks · `⌘K` search · `Esc` close

## Install (developer mode)

1. Download or clone this repo.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and select this folder.
4. Open a new tab, click **⚙**, and connect your accounts (below).

## Run it as a website (Vercel)

Import this repo in Vercel with the **Other** framework preset and no build command. Pick the branch that has `vercel.json`.

The website keeps its data in that browser only and doesn't sync with the extension: move it with **⚙ → Back up** and **Restore**. Bookmarks and the Dia new-tab redirect need the extension. Notion and Calendar requests pass through `api/`, so your deployment sees your Notion token and calendar link while relaying them; it doesn't store them.

## Connect your accounts

**Notion tasks**
1. Create an internal connection at [app.notion.com/developers/connections](https://app.notion.com/developers/connections) with *Read* and *Update content*, and copy its API token.
2. In the connection's **Content access** tab, add the page you want to show.
3. In Orbit's ⚙, paste the page URL and the token.

**Google Calendar**
Google Calendar → ⚙ Settings → your calendar → *Integrate calendar* → copy **Secret address in iCal format**, then paste it into Orbit's ⚙. Add one per line for multiple calendars.

**Apple Shortcuts**
Click **+ Add an Apple Shortcut** under the search bar and type the shortcut's exact name.

## Privacy

There are no accounts and no servers. Everything (habits, settings, tokens) is stored locally in your browser with `chrome.storage`. Orbit only talks to the services you connect (Notion's API and your Google Calendar feed). Use **⚙ → Back up** to export your data to a file.

## Built with

- Manifest V3, vanilla JavaScript (ES modules), HTML, CSS. No framework, no build step.
- [Notion API](https://developers.notion.com/) for tasks and two-way checkbox sync
- [ical.js](https://github.com/kewisch/ical.js) (MPL-2.0) for parsing calendar feeds
- Chrome APIs: `storage`, `bookmarks`, `search`, `tabs`, `declarativeNetRequest`, `favicon`
- Fonts: Instrument Serif, Fredoka, Patrick Hand (SIL Open Font License)

## Project structure

```
manifest.json     extension config
newtab.html/.css  page layout and theme (background, Saturn, glass UI)
newtab.js         startup, settings, backup/restore
juststart/        the habit screen: logic.js, store.js, view.js (tests in tests/)
notion.js         Notion notepad view
calendar.js       3-day / 30-day calendar
bookmarks.js      bookmarks browser
shortcuts.js      Apple Shortcuts buttons
sheets.js         side buttons and pop-out views
search.js         "Ask anything" search bar
background.js     Dia new-tab support
lib/, fonts/      third-party library and fonts (with licenses)
```
