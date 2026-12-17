# Tests

OrganizeMe is tested on four levels. Each level answers a different question, so none of them replaces another.

| Level | Tool | Answers the question | Location | Tests |
|---|---|---|---|---|
| API and server | Node test runner | Does the backend store and return the right data, and does the server start and upgrade a database correctly? | `backend/test/` | 190 |
| Unit and component | Vitest, Vue Test Utils, jsdom | Does each function, store, and component behave correctly on its own? | `frontend/tests/unit/` | 799 |
| Browser, development server | Playwright with Chromium, axe-core | Does the whole app work in a real browser, including accessibility and failures? | `frontend/tests/e2e/` | 379 |
| Browser, production build | Playwright with Chromium | Does the built app that a user would receive work? | `frontend/tests/production/` | 16 |
| Other browsers | Playwright with Firefox and WebKit | Do the core features work outside Chromium? | `frontend/tests/e2e/` (core specs) | 291 in Firefox, 291 in WebKit (2 skipped in Firefox, 1 in WebKit) |

In total, 1,960 test runs (backend 190, unit 799, Chromium 379, production 16, Firefox 291, WebKit 291). Last full run: December 15, 2026. No test failed.

A GitHub Actions workflow is set up to run all of this on every push, see [Continuous integration](#continuous-integration).

## Running the tests

Install the dependencies first, see [Installation](README.md#installation).

```bash
cd backend
npm test                       # API and server tests
```

```bash
cd frontend
npm test                       # unit and component tests
npm run test:watch             # re-run on every change
npm run test:coverage          # with a coverage report in frontend/coverage/

npm run test:e2e               # browser tests in Chromium, against the dev server
npm run test:e2e:production    # smoke tests against the built app
npm run test:e2e:browsers      # core browser tests in Firefox and WebKit
```

The browser tests need browsers. Playwright installs its own, once:

```bash
cd frontend
npx playwright install chromium firefox webkit
```

To use a browser that is already installed instead of Chromium, name it. Microsoft Edge and Google Chrome both work:

```bash
PW_CHANNEL=msedge npm run test:e2e      # PowerShell: $env:PW_CHANNEL='msedge'; npm run test:e2e
```

The browser tests start their own backend and frontend with a throw-away database in the temporary folder of your system, so your own data is never touched. The development suite uses ports 3181 and 5281, the production suite 3182 and 5283. A full Chromium run takes about nine minutes because all tests share one database and run one after another.

Useful variants:

```bash
npx playwright test layout.spec.js            # one file
npx playwright test -g "night"                # tests whose name matches
npx playwright show-report                    # open the HTML report of the last run
```

The key states are saved as screenshots in `docs/tests/` on every Chromium run, which is where the images below come from. Runs in Firefox and WebKit save theirs in `docs/tests/browsers/`.

## Continuous integration

`.github/workflows/tests.yml` runs on every push to `main` and on every pull request:

| Job | What it runs |
|---|---|
| API tests | `npm ci` and `npm test` in `backend` |
| Unit tests and build | `npm run test:coverage` and `npm run build` in `frontend`, coverage report as artifact |
| Browser tests (Chromium) | the development suite and the production suite, reports as artifacts |
| Browser tests (Firefox, WebKit) | the core browser tests, one job per browser |
| Allure dashboard | merges the results of all jobs into one dashboard, as artifact |

On GitHub the browser tests wait longer (60 seconds per test, 15 seconds per check) and retry a failed test once. A test that only passes on the retry is marked "flaky" in the run, so it stays visible. Locally there is no retry.

The workflow runs on every push and was green at the last push (December 12, 2026). If a step fails there for a reason that does not show up locally, the likely candidates are the browser installation (`playwright install --with-deps`), the native SQLite module, and timing on the slower runners.

## Test dashboard and Allure report

All tests write their results for [Allure](https://allurereport.org): the API tests (Node's test runner, converted by `scripts/backend-allure.mjs`), the unit and component tests, and the browser tests. `npm run test:report` runs everything and builds two things from the results:

- **The dashboard**, four pages made by this project (`scripts/test-dashboard.mjs`) in the colours of the book: **Dashboard** (key figures, testing pyramid, duration by suite, trend over the runs, slowest tests, coverage, accessibility checks, `npm audit`), **Tests** (every test, searchable and filterable by suite, layer, failed and slow, sortable by time), **Coverage** (by folder and by file, weakest first) and **Runs** (every earlier run with its change to the one before). The pages are plain HTML without external files and follow the light or dark setting of the system.
- **The Allure report** (`index.html`), with the steps, screenshots and traces of every test.

```bash
cd frontend
npm run test:report                    # API, unit, Chromium and production tests, then the report and the dashboard
npm run test:report -- --no-e2e        # without the browser tests (about 1.5 minutes)
npm run test:report -- --report-only   # only rebuild from the results that exist
npm run test:open                      # shows the dashboard on http://localhost:5519 (stop it with Ctrl+C)
```

The report is built even when a run failed. The results are in `frontend/allure-results/`, the report and dashboard in `frontend/allure-report/`; both folders and the history file `allure-history.jsonl` (it gives the trend and the Runs page) are not in git. **On the web.** After every push to `main`, the workflow publishes the dashboard with GitHub Pages: `https://trancemeli.github.io/OrganizeMe/` shows the dashboard, and `.../report/` the Allure report. Pull requests do not publish. Pages must be switched on once: in the repository, Settings, Pages, Source: **GitHub Actions**. The site is public because the repository is. It shows test names, counts and the `npm audit` result of the last run on `main`. The trend on the web has one point per run that the job knows; the history of earlier runs is not kept between CI runs.

On GitHub, every job uploads its results and the last job, "Allure dashboard", merges them with the API tests and builds the report and the dashboard as the artifact `allure-report`. Download it, unpack it, and open `organizeme-dashboard.html`.

## What the API and server tests cover

| File | Tests | Checked |
|---|---|---|
| `api.test.js` | 178 | Entries, drawings, todos and snippets: create with generated ids and defaults, list, update, delete, a missing or wrong title is rejected with 400, an update of an unknown id answers 404, the Markdown mode, PNG data URLs, a 2 MB drawing is accepted and a body above 10 MB is rejected, the done flag as 1 and 0, multi-line and Unicode code, newest item first even within the same second, CORS, unique ids, quotes in titles cannot break the SQL, unknown routes answer 404, updating or deleting an unknown id answers success (documented, . Length limits: a title above 200 characters and a note or code above 200,000 are refused with 400 on every older route, also on update; exactly the limit is accepted. Settings: the shape is checked, an invalid body answers 400, `DELETE` forgets them. Todos with due dates: a real day or none, a `PUT` without `due` clears it. Events: real calendar days including leap years, optional time and end time (the end needs a start and must be later), all-day events first in the list, length limits. Links: only `http` and `https` are saved (a table of `javascript:` variants, `data:`, `file:`, `blob:`, `mailto:` and more is refused, also on update, and nothing is stored then), no user name or password in the address, the host name as the title, length limits, quotes in a title |
| `server.test.js` | 12 | `server.js` started as a real process: it listens on `PORT`, creates the database at `DB_PATH`, keeps the data across a restart, exits with a clear message when the database cannot be opened, and upgrades a database from before the Markdown mode, before due dates, and before end times existed, and an oldest-layout database (no mode, due date, events, links, or settings) with data in every table that starts twice, keeps everything, gets its four tools, and works with events, links, and due dates |

## What the unit and component tests cover

| File | Tests | Checked |
|---|---|---|
| `utils/debounce.test.js` | 6 | Delay, latest arguments win, a separate timer per item, custom ids, failed saves are logged |
| `utils/api.test.js` | 11 | Request paths and methods, JSON bodies, error messages, retryable and non-retryable failures |
| `utils/date.test.js` | 3 | US date format with weekday, padding, empty values |
| `utils/sanitize.test.js` | 4 | The text of a note keeps its formatting; event handlers, scripts, frames and `javascript:` links are removed |
| `utils/dates.test.js` | 26 | Calendar maths on plain `YYYY-MM-DD` strings: leap years, month grids, weeks, due status (overdue, today, later), durations and time ranges, "Today" and "Tomorrow" over a year end and a leap day |
| `utils/search.test.js` | 8 | Every word must match, case is ignored, the query is plain text and not a pattern, HTML is stripped, snippets |
| `utils/url.test.js` | 13 | Only `http` and `https` pass, a list of other schemes is refused, spaces, passwords, empty input, `safeHref` |
| `config.test.js` | 3 | The backend address, its override with `VITE_API_BASE`, and its use by every request |
| `services.test.js` | 18 | Each service calls the right path and method |
| `registry.test.js` | 37 | Every tool manifest has the whole contract, unique ids, shortcuts, and colour tokens; the `quickAdd` and `search` entries behave; starter sets only name real tools |
| `composables/useSaveStatus.test.js` | 15 | Idle, saving, saved, error, parallel requests, stale failures, retry, dismiss, and no Retry when the server answered 400 or 404 ("the item no longer exists") |
| `composables/useFocusTrap.test.js` | 3 | The focus returns to the button that opened a dialog, also when the browser did not focus the click and the dialog is created by that click; a dialog opened with a shortcut does not jump back to an old click |
| `composables/useDialog.test.js` | 6 | Confirm resolves true or false, a second dialog cancels the first, defaults |
| `stores/entryStore.test.js` | 17 | Load, create (also from quick add), delete with confirmation, debounced autosave, switching entries, a mode switch starts empty |
| `stores/todoStore.test.js` | 15 | Open and done lists, trim and ignore blank titles, toggle flips at once, rename, delete |
| `stores/drawingStore.test.js` | 11 | Numbering, one save per burst of strokes, a pending save survives switching |
| `stores/codeStore.test.js` | 10 | Starter snippet, title, code and language saves, delete, language list |
| `stores/settingsStore.test.js` | 32 | Loading and saving the tool choice, tools missing from the saved settings join as hidden and new, unknown ids are ignored, order, the first-start flow, a failed save |
| `todo/todo-due.test.js` | 19 | Due dates in the store: order, overdue and today lists, filters, setting and clearing a date, the due chip |
| `calendar/calendarStore.test.js` | 32 | Events by day, the three views and their paging, end times (an end before the start is refused), the saved view |
| `calendar/calendar-components.test.js` | 53 | Month grid with arrow keys and roving focus, week view, agenda list, add form, event fields, names for screen readers |
| `links/links.test.js` | 24 | Link store, grouping by collection, the form with its live address check, links open with `rel="noopener noreferrer"`, a bad address in the data is shown as text and never as a link, HTML in a note stays text |
| `composables/useLayoutPrefs.test.js` | 9 | The share of the left page and the height of the list: defaults, per tool, limits, reset, saved and read again, damaged values |
| `components/simple-components.test.js` | 18 | Page actions, item list (with its resize handle), empty state, loading skeleton |
| `components/SaveStatus.test.js` | 7 | Live region, every state in words and icon, Retry and Dismiss |
| `components/DialogHost.test.js` | 17 | Alert dialog roles, Cancel focused first, Escape, backdrop click, focus trap, focus returns, also in browsers that do not focus clicked buttons |
| `components/ToolsDialog.test.js` | 18 | The tool list, switches, order, the "not in your book" list, starter sets, at least one tool stays on |
| `components/WelcomePage.test.js` | 8 | The first-start page, starter sets, choosing and starting |
| `components/ShortcutsDialog.test.js` | 5 | The shortcut list: labelled modal, one line per shown tool, hidden tools left out, quick add only when offered, closing |
| `components/QuickAddSearch.test.js` | 21 | Quick add: kinds, fields, messages, rapid entry, focus; search: grouped results, limits, no results, opening a result |
| `components/todo-components.test.js` | 20 | Todo editor and preview: sections, add, toggle, rename, delete, names for screen readers, progress and its edge cases |
| `components/preview-components.test.js` | 12 | Entry preview (rich text, Markdown, badges, dates) and drawing preview |
| `components/EntryEditor.test.js` | 20 | The real rich text editor in jsdom: toolbar, text box role, saving, bold, font size, switching entries never mixes up text, Markdown mode, mode switch |
| `drawing/DrawingCanvas.test.js` | 28 | The page with a Konva stand-in: strokes from pointer down to up, no pointer events for strokes, handles of a picture start no stroke, one save per burst, the preview taken after the page was drawn, nothing saved on opening, canvas resize by handle and arrow keys, clear with confirmation, PNG download, problems, new and delete |
| `drawing/DrawingToolbar.test.js` | 11 | Named controls, pen and eraser, line caps, colour and brush size, remove button only with a selected picture, file picker, a file that is no picture |
| `drawing/drawingData.test.js` | 19 | Saved format: round trip, empty drawing, damaged text, older PNG drawings, repairs, only embedded pictures, size limits, preview |
| `drawing/useDrawingState.test.js` | 25 | Tool, colour and brush state, strokes, pictures (add, limits, remove), canvas size, loading a scene, the last opened drawing wins, large pictures scaled down |
| `components/BookCover.test.js` | 4 | The front cover is one named button that opens the book |
| `components/code-components.test.js` | 18 | Code editor with a fake Monaco (language, theme, typing, switching without saving, dispose) and the highlighted preview, including unknown languages and HTML in code |
| `App.test.js` | 84 | Start-up, skeleton, welcome page, tabs and their order, shortcuts, empty states, server errors, night mode, easy-read, saved settings, blocked storage, resizing, narrow layout, the Tools dialog, quick add and search, the shortcut help |
| `App.overflow.test.js` | 5 | More tools than fit the book: the "+N more" tab, with made-up tools |
| `design-rules.test.js` | 83 | Colour contrast of every token pair in day and night mode for every tool, the title and switches on the cover (7:1 for the title), no text below 12 px, no removed focus rings, reduced motion, reading width |

### Design rules as tests

`design-rules.test.js` reads the design tokens from `frontend/src/App.vue` and calculates the WCAG contrast of every pair that matters. If someone changes a colour and breaks a rule, the test names the pair that failed.

| Rule | Limit |
|---|---|
| Body and secondary text on every surface | at least 4.5 : 1 |
| Text on the accent of each tool, also on hover | at least 4.5 : 1 |
| Outlines of fields and buttons | at least 3 : 1 |
| Error, success, and dialog text | at least 4.5 : 1 |
| Font size | nothing below 12 px or 0.75 rem |
| Focus outline | never removed without a replacement |
| Animations | stopped for `prefers-reduced-motion` |
| Entry text | width capped at 65 characters |

### Coverage

`npm run test:coverage` measures the unit and component tests. Only `src/main.js`, which just mounts the app, is left out. The statements below are from the last run.

| Area | Statements |
|---|---|
| Whole frontend | 96.1 % (branches 93.5 %, functions 94.8 %, lines 96.9 %) |
| `App.vue` | 93.0 % |
| Shared and new dialogs | 95 to 100 % per file |
| Stores | 96 to 100 % per file |
| `EntryEditor.vue` | 91.5 % |
| `CodeEditor.vue` | 94.3 % |
| `CodePreview.vue` | 92.8 % |
| `TodoEditor.vue` | 90.3 % |
| `DrawingCanvas.vue` | 92.7 % |

The coverage figure is for the unit and component tests only. The browser tests are not measured, so the real coverage is higher. Monaco and the canvas are replaced by fakes in the unit tests, which check what the components ask for, not what the browser draws. The browser tests check that.

## What the browser tests cover

`frontend/tests/e2e/`, run in Chromium at 1400 × 820 px unless the test says otherwise.

| File | Tests | Checked |
|---|---|---|
| `notebook.spec.js` | 11 | First entry from the empty state, autosave and reload, saved time, rename, switching entries without mixing content, toolbar formatting, Markdown preview, mode switch, numbering |
| `drawing.spec.js` | 32 | Toolbar, pen and eraser, colour, brush size, line caps, strokes saved as objects with a preview, pictures (insert, move, resize, remove, not a picture file), canvas size by handle and keys and kept after a reload, white paper with grain, clear with confirmation, PNG download, drawings from before (PNG, damaged, saved web address never loaded), gallery. Runs in all three browsers |
| `book-cover.spec.js` | 10 | The corner at the bottom left, the closed book as one plain brown cover with ORGANIZEME in the middle, pages hidden from keyboard and screen readers, open with click, Enter and Space, size and tool kept, open again after a reload, no corner on a narrow screen, axe scan in day and night mode. Runs in all three browsers |
| `todos.spec.js` | 12 | Sections, progress, add with Enter and the plus button, blank todos, check off and back, rename, delete with confirmation, all done |
| `todos-due.spec.js` | 13 | Due dates: add with a date, order, overdue and today marked with icon and text, the All, Today and Overdue filters, clearing a date, axe scan in day, night and narrow |
| `code.spec.js` | 10 | Snippet in Monaco, highlighted preview, typing is saved, rename, language, new snippet, switching without mixing, delete |
| `calendar.spec.js` | 39 | Adding events, the month grid with the keyboard, all-day and timed events, end times and durations, week and agenda views and the saved choice, 29 days in February, "today" in four time zones (Auckland, Los Angeles, Kiritimati, Pago Pago), narrow screen |
| `links.spec.js` | 26 | Saving into collections, links open in a new tab without access to the book, the live address check, `javascript:`, `data:`, `file:` and `vbscript:` are not saved (also not by the server), a bad address already in the data is plain text, a note stays text, no request to other hosts, search, narrow, night, axe scan |
| `tutorial.spec.js` | 1 | The first-day tutorial from [documentation.md](documentation.md#tutorial-your-first-day-with-organizeme), step by step: starter set, note, todos with dates, event, quick add, search, adding a tool. It also takes the pictures the tutorial shows (`docs/screenshots/tutorial-*.png`) |
| `failures.spec.js` | 11 | An item that was deleted in another tab: the change is refused with "the item no longer exists", there is no Retry, and other items still save. The new tools when the server does not answer: an event, link, todo, or quick add that cannot be saved keeps what was typed and works when the server is back, Retry for changed dates, an item that cannot be deleted stays, and "Can't reach the server" with Try again when the events or links cannot be loaded |
| `html-safety.spec.js` | 11 | Markup in titles, notes, collection names and search words is shown as text in todos, calendar (every view), links, the delete dialog, the search, and quick add, and nothing runs. The text of a note (rich text and Markdown) keeps its formatting, but scripts, event handlers and `javascript:` links are removed (DOMPurify) |
| `shortcuts.spec.js` | 9 | The shortcut list: opens with the button and with `?`, follows the shown tools, does not take the `?` from a text field, focus comes back, tooltips on quick add and search, axe scan in day, night and narrow |
| `quick-search.spec.js` | 28 | Quick add of a note, todo, and event, rapid entry, search across tools and opening a result, narrow screen, axe scan in day, night and narrow |
| `tools.spec.js` | 28 | Only the saved tools show, in the saved order; settings are requested before data and a hidden tool's data is not; a hidden tool keeps its data and returns with it; unknown ids and damaged saved settings are handled; shortcuts keep their digit; the Tools dialog opens, closes with Escape, traps the keyboard, hides and shows tools, reorders with the keyboard, locks the last tool, applies a starter set; night mode and the narrow bottom sheet |
| `limits.spec.js` | 12 | The same thing sent twice (a double click or a second Enter adds one todo, one link, one event), very long text (titles are cut at 200 characters by the fields and refused by the server, a note of 180,000 characters is saved, long words and long titles never widen the page), and a reload with a dialog open or the Back button loses nothing. Chromium only |
| `welcome.spec.js` | 13 | The first-start page for an empty diary, starter sets, it is not shown twice, existing diaries and a server error skip it, narrow screen, keyboard only, axe scan |
| `resize.spec.js` | 18 | The handle between the pages (drag, 30 to 70 percent, arrow keys, Home, End, Enter, double click, kept per tool after a reload, damaged value ignored, none on a narrow screen) and the handle of the list (drag, limits, arrow keys, reset, kept after a reload, a separate size per tool), axe scan with both handles in day and night mode. Runs in all three browsers |
| `layout.spec.js` | 30 | Tabs and shortcuts, tooltips, night mode and its persistence, easy-read font, resizing and its limits, narrow layout, no sideways scrolling from 420 to 1920 px |
| `states.spec.js` | 18 | Loading skeleton, three empty states, server error and Try again, failed save and Retry, Dismiss, slow save, the confirmation dialog |
| `accessibility.spec.js` | 34 | axe scan of every tool in both modes plus dialog, empty state, narrow layout and error banner, keyboard operation, focus rings, names, live region, reduced motion |
| `robustness.spec.js` | 11 | The connection drops and returns mid-session, several failed edits and one Retry, a later save replaces an old failure, two tabs (last save wins), 300 entries, a 3 MB drawing, damaged saved settings, no requests to other websites, bundled fonts |

### Production build tests

`frontend/tests/production/production.spec.js`, 16 tests. They build the app with `vite build`, serve it with `vite preview`, and use the same helpers as the browser tests. The development server adds tools such as the Vue devtools, so only these tests show what a user receives.

- the app starts, loads data, and a first entry can be written and saved
- every tool opens without console errors or warnings, without requests to other websites, and without failed requests
- no development tooling is included
- scripts, styles and fonts are served with the right content types, and both bundled fonts load
- the code editor starts with a worker and highlights
- the app works when local storage is blocked, and remembers its settings when it is not
- the JavaScript of the first page stays below 6 MB (it is about 5 MB today)
- all six tools open with their data (due dates, an event, a link) and the three calendar views switch, without console errors, requests to other websites, or failed requests
- quick add, search, the shortcut list, and the Tools dialog work in the build, and hiding a tool is saved
- the welcome page of a new diary starts with a starter set

### Accessibility scan

The scan uses [axe-core](https://github.com/dequelabs/axe-core) with the rule sets WCAG 2.0, 2.1, and 2.2 level A and AA. The Monaco editor and the Vue devtools button of the dev server are third-party code and are excluded. Everything else must report zero violations.

### Other browsers

Firefox and WebKit run the specs that exercise the app itself: notebook, drawing, todos, todos with due dates, code, states, calendar, links, quick add and search, the Tools dialog, the welcome page, the shortcut list, the failure cases, the markup safety checks, and the resize handles. The layout measurements, the robustness checks, the tutorial pictures, and `accessibility.spec.js` use Chromium tooling or Chromium-specific numbers and stay in Chromium. The axe scans inside the other specs run in all three browsers.

| Browser | Tests | Result |
|---|---|---|
| Firefox | 291 | 289 passed, 2 skipped |
| WebKit | 291 | 290 passed, 1 skipped |

## Problems the tests found

Writing the tests turned up real problems in the app. All of them are fixed.

| Found by | Problem | Fix |
|---|---|---|
| axe scan | Selects, todo checkboxes and todo titles had no accessible name; the rich text area was not announced as a text box; the scrolling drawing preview could not be reached with the keyboard | Names, roles and a tab stop added |
| Browser tests | Entries created within the same second came back in any order | The backend sorts by `rowid` as well |
| Server test | A database that could not be opened crashed the server with a stack trace instead of the intended message | `db.js` reports the failed open to `initDb()` |
| Production test | Monaco logged worker warnings and ran its worker code on the main thread, which can freeze the page | `monacoEnvironment.js` provides a worker per language |
| WebKit run | The focus did not return to the delete button after the dialog closed, because Safari does not focus clicked buttons | The dialog remembers the pressed control |
| WebKit run | The quick add, search and Tools dialogs, which are created by the click that opens them, did not give the focus back to their button, because the press was noticed too late | One listener for the whole page notices the press before any dialog exists |
| Browser tests | The text of a note was shown as HTML without cleaning, so a pasted `<img onerror=…>` ran when the note was opened (found by `html-safety.spec.js`) | `safeHtml()` in `utils/sanitize.js` (DOMPurify) cleans rich text and Markdown before they are shown |
| `limits.spec.js` | A double click on the plus button, on Save link or on Add saved the same todo, link or event twice | The three forms ignore a second submit while the first is being saved |
| Test guide | Updating an unknown id answered success and a bad title or field type failed with a database error | The routes check their input (`validate.js`): `400` for bad input, `404` for an update of an unknown id |
| Test guide | A change to an item that was deleted in another tab showed "Couldn't save" with a Retry button that could never work | Answers of 400 and 404 offer no Retry, and a 404 says "the item no longer exists" |
| Unit test | A comment in a template turned `SaveStatus.vue` into a fragment | The comment moved into the script |

## Screenshots

The images are produced by the browser tests, so they show what the tests actually saw. The two report images were taken from the HTML reports of the last run.

### Main pages

| Notebook | Notebook, night mode |
|---|---|
| ![Notebook](docs/tests/notebook.png) | ![Notebook in night mode](docs/tests/notebook-night.png) |

| Notebook with a Markdown entry | Easy-read entry font |
|---|---|
| ![Markdown entry](docs/tests/notebook-markdown.png) | ![Easy-read mode](docs/tests/notebook-easy-read.png) |

| Drawing | Todos |
|---|---|
| ![Drawing](docs/tests/drawing.png) | ![Todos](docs/tests/todos.png) |

| Code | 300 entries |
|---|---|
| ![Code](docs/tests/code.png) | ![A notebook with 300 entries](docs/tests/many-entries.png) |

### States

| Loading | Server unreachable |
|---|---|
| ![Loading skeleton](docs/tests/state-loading.png) | ![Server error banner](docs/tests/state-server-error.png) |

| Save failed, with Retry | Connection lost during typing |
|---|---|
| ![Failed save](docs/tests/state-save-failed.png) | ![Offline](docs/tests/state-offline.png) |

| Empty notebook | Empty drawing |
|---|---|
| ![Empty notebook](docs/tests/state-empty-notebook.png) | ![Empty drawing](docs/tests/state-empty-drawing.png) |

| Empty code |
|---|
| ![Empty code](docs/tests/state-empty-code.png) |

### Tools and new tools

| Six tools in the book | Choose your tools |
|---|---|
| ![Six tools](docs/tests/tabs-six-tools.png) | ![Tools dialog](docs/tests/tools-dialog.png) |

| Welcome page | Todos with due dates |
|---|---|
| ![Welcome page](docs/tests/welcome.png) | ![Todos with due dates](docs/tests/todos-due.png) |

| Calendar, month | Calendar, week |
|---|---|
| ![Calendar](docs/tests/calendar.png) | ![Calendar week view](docs/tests/calendar-week.png) |

| Calendar, agenda | Links |
|---|---|
| ![Calendar agenda](docs/tests/calendar-agenda.png) | ![Links](docs/tests/links.png) |

| Quick add | Search |
|---|---|
| ![Quick add](docs/tests/quick-add.png) | ![Search](docs/tests/search.png) |

### Dialog and focus

| Delete confirmation | Delete confirmation, night |
|---|---|
| ![Delete dialog](docs/tests/dialog-delete.png) | ![Delete dialog at night](docs/tests/dialog-delete-night.png) |

| Visible focus ring |
|---|
| ![Focus ring on a button](docs/tests/focus-ring.png) |

### Narrow screen

| Write page | Entries page |
|---|---|
| ![Narrow write page](docs/tests/narrow-write.png) | ![Narrow entries page](docs/tests/narrow-entries.png) |

### Production build

| The built app |
|---|
| ![Notebook in the production build](docs/tests/production-notebook.png) |

### Other browsers

| Firefox | WebKit |
|---|---|
| ![Notebook in Firefox](docs/tests/browsers/firefox-notebook.png) | ![Notebook in WebKit](docs/tests/browsers/webkit-notebook.png) |

| Firefox, drawing | WebKit, drawing |
|---|---|
| ![Drawing in Firefox](docs/tests/browsers/firefox-drawing.png) | ![Drawing in WebKit](docs/tests/browsers/webkit-drawing.png) |

### Test reports

| Playwright report | Coverage report |
|---|---|
| ![Playwright HTML report](docs/tests/report-playwright.png) | ![Coverage report](docs/tests/report-coverage.png) |

## Adding a test

1. Put a test for a function, store or component next to its siblings in `frontend/tests/unit/`. Mock the service of a store, as the existing store tests do.
2. Put a test for something a user does in `frontend/tests/e2e/`. Start with `resetData()` and `seed()` from `helpers.js` so the test does not depend on earlier ones. Use `openNotebook(page)` when the test needs the rich text editor.
3. Put a test that must run against the built app in `frontend/tests/production/`.
4. Call `shot(page, 'name')` when a state is worth showing in this file.
5. Write the test name as a sentence that says what is expected, for example "keeps the todo when the user cancels the deletion".
6. Run the suites and update the counts in this file.
