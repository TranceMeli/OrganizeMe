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

- **A book that closes:** the corner at the bottom left closes the book to a plain leather cover; a click opens it again.
- **Six tools, one tab each:** notebook (rich text or Markdown), drawing (pen, eraser, line caps, pictures you can move, resize and turn, a canvas you resize by its corner), todos, code snippets, calendar, and links. The page colour follows the active tool.
- **Choose your tools:** a welcome page offers starter sets on the first start, and the Tools tab switches tools on and off later. A hidden tool keeps its data and returns with it.
- **Todos with due dates:** overdue todos are marked with an icon and text, and filters show all, today, or overdue.
- **Calendar:** events with a time and an end time, as a month, a week, or an agenda. Dates are plain text, so no time zone can move an event to another day. There is no sync with Google or Outlook, on purpose.
- **Links:** web addresses in collections. Only `http` and `https` are accepted, links open in a new tab, and nothing is loaded from the linked sites.
- **Quick add and search:** add a note, todo, or event from any tool (`Alt` + `Q`) and search every tool you show (`Alt` + `S`).
- **Autosave with feedback:** a status next to each page title shows "Saving…", "Saved 7:47 PM", or "Couldn't save" with a retry button.
- **Day and night mode**, a choice between handwriting (Caveat) and an easy-read font, and a book that fills the window and can be resized. You can also move the binding between the two pages and give the list of items more or less room, by mouse or keyboard. The title and these switches sit on the leather cover. On screens narrower than 900 px it shows one page at a time.
- **Accessible:** WCAG AA contrast in day and night mode, names for screen readers, visible focus, and an automatic axe scan in the test suite.

| Notebook, night | Todos |
|---|---|
| ![Notebook in night mode](docs/screenshots/notebook-dark.png) | ![Todos module](docs/screenshots/todos.png) |

| Code | Narrow screen |
|---|---|
| ![Code module](docs/screenshots/code.png) | ![Narrow screen layout](docs/screenshots/narrow.png) |

| Drawing, with a picture you can move and resize | The closed book |
|---|---|
| ![Drawing module](docs/screenshots/drawing.png) | ![The closed book with its name plate](docs/screenshots/book-closed.png) |

| Calendar, week view | Links |
|---|---|
| ![Calendar week view](docs/screenshots/calendar-week.png) | ![Links module](docs/screenshots/links.png) |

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

Open <http://localhost:5391> (set in `frontend/vite.config.js`; Vite fails instead of picking another port when it is taken). The backend listens on <http://localhost:3001>.

A new diary opens on a welcome page. Choose a starter set, such as **Planner**, and select **Start writing**. The book opens with your first tool. To check that the backend answers (a new diary returns an empty list):

```bash
curl http://localhost:3001/todos
```

```json
[]
```

## Usage

| Keys | Action |
|---|---|
| `Alt` + `1` to `6` | Open notebook, drawing, todos, code, calendar, or links |
| `Alt` + `N` | New item in the current tool |
| `Alt` + `Q` | Quick add a note, todo, or event |
| `Alt` + `S` | Search all shown tools |
| `?` | List all shortcuts |
| `Esc` | Close a dialog |

Tools added in a newer version start hidden. Open the **Tools** tab to switch them on. The [tutorial](documentation.md#tutorial-your-first-day-with-organizeme) walks through a first day with the app, and the [how-to guides](documentation.md#how-to-guides) cover single tasks such as backing up the diary.

## Configuration

All settings are optional.

| Variable | Used by | Description | Default |
|---|---|---|---|
| `PORT` | backend | Port of the API | `3001` |
| `DB_PATH` | backend | Location of the SQLite file | `backend/entries.db` |
| `VITE_API_BASE` | frontend | Address of the API | `http://localhost:3001` |

Set `VITE_API_BASE` in `frontend/.env.local` when the backend runs on another port, for example `VITE_API_BASE=http://localhost:4000`. Preferences such as the book size and day or night mode are stored in your browser's local storage.

## Documentation

- [documentation.md](documentation.md): a tutorial, how-to guides, the reference (REST API, settings, shortcuts, where data is stored), and explanations of the design decisions.
- [tests.md](tests.md): what the tests cover, how to set up the browsers, and screenshots of the tested states.
- [CONTRIBUTING.md](CONTRIBUTING.md): how to work on the code and add a tool.

## Tests

```bash
cd backend && npm test                          # API and server tests
cd frontend && npm test                         # unit and component tests
cd frontend && npm run test:e2e                 # browser tests in Chromium
cd frontend && npm run test:e2e:production      # smoke tests against the built app
cd frontend && npm run test:e2e:browsers        # core browser tests in Firefox and WebKit
cd frontend && npm run test:report               # all of it, as a dashboard and an Allure report (then: npm run test:open)
```

A GitHub Actions workflow in `.github/workflows/tests.yml` runs everything on each push.

### Test dashboard

`npm run test:report` runs all suites (API, unit, browser) and builds a dashboard with the success rate, the testing pyramid, duration, the trend over the runs, the slowest tests, coverage, and the accessibility and `npm audit` results, plus the full Allure report. `npm run test:open` shows it on <http://localhost:5519>. After every push to `main`, the workflow publishes the dashboard of that run: <https://trancemeli.github.io/OrganizeMe/>. [tests.md](tests.md#test-dashboard-and-allure-report) explains it.

![Test dashboard](docs/screenshots/test-dashboard.png)

## Known limitations

- Single user. The API has no authentication, so run it only on a machine you trust.
- Switching an entry between rich text and Markdown starts it empty, because the two formats cannot be converted into each other.
- Titles are limited to 200 characters, and the text of a note or a code snippet to 200,000. The server refuses more with a 400.

## Contributing

Bug reports and ideas are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first.

## Help and support

Open an [issue](https://github.com/TranceMeli/OrganizeMe/issues) for questions, bugs, and feature requests.

## License

No license has been chosen yet, so all rights are reserved by default. Please open an issue before reusing the code.
