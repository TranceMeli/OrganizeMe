# OrganizeMe

![Vue 3](https://img.shields.io/badge/Vue-3-42b883?logo=vuedotjs&logoColor=white&style=for-the-badge&logoSize=auto)
![Vite](https://img.shields.io/badge/Vite-8-646cff?logo=vite&logoColor=white&style=for-the-badge&logoSize=auto)
![Pinia](https://img.shields.io/badge/Pinia-3-f7d336?logo=pinia&logoColor=black&style=for-the-badge&logoSize=auto)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white&style=for-the-badge&logoSize=auto)
![SQLite](https://img.shields.io/badge/SQLite-3-003b57?logo=sqlite&logoColor=white&style=for-the-badge&logoSize=auto)
![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A5%2020.19-5fa04e?logo=nodedotjs&logoColor=white&style=for-the-badge&logoSize=auto)

OrganizeMe is a personal digital diary that runs on your own computer. Notes, drawings, todos, code snippets, events, and links live in one place, laid out as an open leather-bound book with one tab per tool. You choose which tools your book shows. Everything is stored in a local SQLite file, with no account and no cloud.

**Status:** experimental personal project, in active development.

![Notebook module in day mode](docs/screenshots/notebook.png)

## Features

- **Six tools, one tab each:** notebook, drawing, todos, code snippets, calendar, and links. The page color follows the active tool.
- **Choose your tools:** a welcome page offers starter sets (Writer, Planner, Everything) on the first start, and the Tools tab switches tools on and off later. Hiding a tool only removes its tab, its data stays in the database and returns when you switch it on again. A new tool starts hidden with a "New" badge. The choice is stored in the database.
- **Notebook:** write in rich text (TipTap) or Markdown. The right page shows a live preview.
- **Drawing:** canvas with pen, eraser, color, and stroke width. Drawings are stored as PNG.
- **Todos:** open and done lists with a progress bar and optional due dates. Overdue todos are marked with an icon and text, and filters show all, today, or overdue.
- **Code:** snippets in the Monaco editor with syntax highlighting for ten languages.
- **Calendar:** events with an optional time and end time, shown as a month, a week, or an agenda. Dates are plain text, so no time zone can move an event to another day. There is no sync with Google or Outlook, on purpose, because that would need an account and the cloud.
- **Links:** web addresses in collections. Only `http` and `https` addresses are accepted, links open in a new tab without access to the book, and nothing is loaded from the linked sites.
- **Quick add and search:** the buttons in the header of the left page (or `Alt` + `Q` and `Alt` + `S`) add a note, todo, or event without leaving the current tool, and search every tool you show.
- **Autosave with feedback:** a status next to each page title shows "Saving…", "Saved 7:47 PM", or "Couldn't save" with a retry button.
- **Day and night mode**, and a choice between handwriting (Caveat) and an easy-read font for entries.
- **Resizable book:** drag the bottom right corner. On screens narrower than 900 px it shows one page at a time.
- **Keyboard shortcuts** for switching tools and creating items.
- **Accessibility:** text meets WCAG AA contrast (4.5 : 1) in day and night mode, controls show a focus ring and have names for screen readers, and animations respect `prefers-reduced-motion`. An automatic axe scan is part of the test suite.

| Notebook, night | Todos |
|---|---|
| ![Notebook in night mode](docs/screenshots/notebook-dark.png) | ![Todos module](docs/screenshots/todos.png) |

| Code | Narrow screen |
|---|---|
| ![Code module](docs/screenshots/code.png) | ![Narrow screen layout](docs/screenshots/narrow.png) |

## Requirements

- [Node.js](https://nodejs.org/) 20.19 or newer, or 22.12 or newer (required by Vite 8). Tested with Node 24.
- npm, which comes with Node.js.

No external services or API keys are needed.

## Installation

```bash
git clone https://github.com/TranceMeli/OrganizeMe.git
cd OrganizeMe

cd backend
npm install
cd ../frontend
npm install
```

If the backend stops with `Could not locate the bindings file`, the native SQLite module was not built. Run `npm rebuild sqlite3` in `backend`. Recent npm versions block install scripts by default; `backend/package.json` already allows the one for `sqlite3`.

## Quick start

Run the backend and the frontend in two terminals.

```bash
cd backend
npm start
```

```bash
cd frontend
npm run dev
```

Open <http://localhost:5174> (set in `frontend/vite.config.js`; Vite fails instead of picking another port when it is taken). The backend listens on <http://localhost:3001>.

On the first start the backend creates `backend/entries.db`. Click **New entry** to write your first page.

## Usage

### Keyboard shortcuts

| Keys | Action |
|---|---|
| `Alt` + `1` to `6` | Switch to the tool in that position: notebook, drawing, todos, code, calendar, links |
| `Alt` + `Q` | Quick add a note, todo, or event |
| `Alt` + `S` | Search all shown tools |
| `Alt` + `N` | Create a new item in the current tool (in Todos: jump to the new-todo field) |
| `Esc` | Close a dialog |

Ctrl shortcuts are not used because browsers reserve `Ctrl` + digits and `Ctrl` + `N`.

### Talking to the API directly

Every collection (`entries`, `drawings`, `todos`, `snippets`, `events`, `links`) supports `GET /<name>`, `POST /<name>`, `PUT /<name>/:id`, and `DELETE /<name>/:id`.

```bash
curl -X POST http://localhost:3001/todos \
  -H "Content-Type: application/json" \
  -d '{"title": "Water the plants"}'
```

The response is the stored todo:

```json
{ "id": "…", "title": "Water the plants", "done": 0, "created_at": "2026-11-17 18:47:03" }
```

| Collection | Fields |
|---|---|
| `entries` | `title`, `content`, `mode` (`richtext` or `markdown`) |
| `drawings` | `title`, `data` (PNG as a data URL) |
| `todos` | `title`, `done`, `due` (optional, `YYYY-MM-DD`) |
| `snippets` | `title`, `code`, `language` |
| `events` | `title`, `date`, `time`, `end_time`, `note` |
| `links` | `title`, `url`, `note`, `collection` |

### Events and links

`/events` and `/links` work like the collections above, with one difference: they check what they receive and answer `400` with `{ "error": "…" }` for anything invalid. `/todos` does the same for `due`.

- **Events:** `title` is required (up to 200 characters), `date` must be a real day written `YYYY-MM-DD`, `time` is optional and written `HH:MM` (no time means an all-day event), `end_time` is optional, needs a `time`, and must be later than it, and `note` is optional text (up to 5000 characters). `GET /events` lists by date, all-day events first within a day, then by time. Dates are plain text on purpose, so no time zone can move an event to another day.
- **Todos:** `due` is optional. `null`, an empty string, or no value means no due date. A `PUT` without `due` clears it.
- **Links:** `url` is required and must be an `http` or `https` address without user name or password (`javascript:`, `data:`, `file:` and the like are refused). `title` defaults to the host name, `note` is optional text (up to 5000 characters), and `collection` is an optional name (up to 60 characters).

### Settings

`GET /settings` returns the saved settings, `{}` for a new diary. `PUT /settings` saves them, `DELETE /settings` forgets them so the next start looks like a new diary (the content stays). The only setting today is `tools`:

```json
{
  "tools": {
    "order": ["notebook", "drawing", "todo", "code", "calendar", "links"],
    "enabled": ["notebook", "todo"],
    "seen": ["notebook", "drawing", "todo", "code", "calendar", "links"],
    "welcomed": true
  }
}
```

`order` lists every tool the user has, `enabled` the ones shown as tabs (at least one, and all of them also in `order`), `seen` the tools whose "New" badge is gone, and `welcomed` whether the welcome page was shown. The API checks the shape, not the names of the tools. Invalid settings are answered with status 400 and `{ "error": "…" }`.

## Configuration

All settings are optional.

| Variable | Used by | Description | Default |
|---|---|---|---|
| `PORT` | backend | Port of the API | `3001` |
| `DB_PATH` | backend | Location of the SQLite file | `backend/entries.db` |
| `VITE_API_BASE` | frontend | Address of the API | `http://localhost:3001` |

Set `VITE_API_BASE` in `frontend/.env.local` when the backend runs on another port:

```bash
VITE_API_BASE=http://localhost:4000
```

The UI preferences (book size, active tool, day or night, entry font) are stored in your browser's local storage.

## Development

```bash
cd frontend
npm run build     # production build, also a quick check that everything compiles
npm run preview   # serve the production build; the backend must be running
```

### Tests

```bash
cd backend && npm test                          # API and server tests
cd frontend && npm test                         # unit and component tests
cd frontend && npm run test:e2e                 # browser tests in Chromium
cd frontend && npm run test:e2e:production      # smoke tests against the built app
cd frontend && npm run test:e2e:browsers        # core browser tests in Firefox and WebKit
```

[tests.md](tests.md) explains what is covered, how to set up the browsers, and shows screenshots of the tested states. A GitHub Actions workflow in `.github/workflows/tests.yml` runs everything on each push.

### Project structure

```
OrganizeMe/
├── backend/           Express API with SQLite
├── docs/screenshots/  Images used in this README
└── frontend/          Vue 3, Vite, Pinia
    └── src/
        ├── App.vue         Book layout, tabs, shortcuts, design tokens
        ├── components/     Shared UI: dialog, save status, item list, empty state
        ├── composables/    Save status and dialog state
        ├── modules/        One folder per tool: components, services, stores, manifest
        │   └── registry.js The list of tools; App.vue only works through it
        ├── styles/         book.css – cover, pages, tabs
        └── utils/          API client, debounce, dates, address check, search
```

### Backup

Stop the backend, then copy `backend/entries.db` together with `entries.db-wal` and `entries.db-shm` if they exist. The files are excluded from Git on purpose.

## Known limitations

- Single user. The API has no authentication, so run it only on a machine you trust.
- Markdown is rendered without sanitising, because only your own notes are shown. Add a sanitiser such as DOMPurify before exposing the app to other people.
- Switching an entry between rich text and Markdown starts it empty, because the two formats cannot be converted into each other.

## Contributing

Bug reports and ideas are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first.

## Help and support

Open an [issue](https://github.com/TranceMeli/OrganizeMe/issues) for questions, bugs, and feature requests.

## License

No license has been chosen yet, so all rights are reserved by default. Please open an issue before reusing the code.
