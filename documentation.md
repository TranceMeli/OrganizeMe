# OrganizeMe documentation

This is the full documentation of OrganizeMe. The [README](README.md) is the short version: what the app is and how to start it. Here you learn the app, solve a task, look something up, or find out why it works the way it does.

| I want to… | Read |
|---|---|
| Try the app for the first time | [Tutorial: your first day with OrganizeMe](#tutorial-your-first-day-with-organizeme) |
| Do one specific thing | [How-to guides](#how-to-guides) |
| Look up a key, a route, a setting | [Reference](#reference) |
| Understand a decision | [Explanation](#explanation) |

---

## Tutorial: your first day with OrganizeMe

In about ten minutes you set up a small diary with a note, todos with due dates, and an event, and you find them again with the search. You need the app running, see [Quick start](README.md#quick-start) in the README. The pictures show the state after each step, with the date set to December 11, 2026.

**1. Choose your tools.** A new diary opens on a welcome page. Pick the starter set **Planner** and choose **Start writing**. The book now has three tabs: Notebook, Todos, and Calendar. Everything else stays out of the way until you want it.

![The welcome page with the Planner set chosen](docs/screenshots/tutorial-1-welcome.png)

**2. Write a note.** Open the Notebook tab and press `Alt` + `N`. Give the entry a title and write something. You do not save anything: the status next to the page title changes from "Saving…" to "Saved" with the time.

![A note in the notebook, saved](docs/screenshots/tutorial-2-note.png)

**3. Add a todo with a date.** Open Todos. Type a title into the new-todo field, set a due date, and press `Enter`. The todo appears in the open list with a chip that shows the date. Add a second one with yesterday's date: it is marked "Overdue", with an icon and text, not only with a colour. Use the filters **All**, **Today**, and **Overdue** above the list to narrow it down.

![Todos with a due date and an overdue todo](docs/screenshots/tutorial-3-todos.png)

**4. Add an event.** Open Calendar. Click a day in the month grid, type a title, add a start time and an end time, and add the event. The right page shows it in the agenda with its length, for example "09:00 to 10:00, 1 h". Switch between **Month**, **Week**, and **Agenda** with the buttons above the grid. The app remembers your choice.

![The calendar in the month view with the new event in the agenda](docs/screenshots/tutorial-4-calendar.png)

![The same week in the week view](docs/screenshots/tutorial-4-calendar-week.png)

**5. Add something without leaving the page.** Stay in the Calendar and press `Alt` + `Q`. Choose **Note**, type a title and some text, and choose **Add**. A message tells you it was added to the Notebook, and the dialog stays open so you can add more. Close it with `Esc`.

![The quick add dialog with a note](docs/screenshots/tutorial-5-quick-add.png)

![The message after adding](docs/screenshots/tutorial-5-quick-add-done.png)

**6. Find it again.** Press `Alt` + `S` and type a word from your note. The results are grouped by tool. Choose one and the book opens that tool with the item selected.

![The search with results grouped by tool](docs/screenshots/tutorial-6-search.png)

**7. Add a tool.** Open the **Tools** tab (the last tab in the column), switch on **Links**, and choose **Done**. A new tab appears.

![The Tools dialog with Links switched on](docs/screenshots/tutorial-7-tools.png)

You have now seen the whole idea: the book shows what you choose, and nothing you hide is ever deleted.

**Next:** the [how-to guides](#how-to-guides) for single tasks, or [Explanation](#explanation) for the reasons behind the design.

---

## How-to guides

### Show or hide a tool

1. Open the **Tools** tab, the last tab in the column (on a narrow screen: the last one in the bar).
2. Switch the tool on or off. At least one tool must stay on.
3. Choose **Done**.

A hidden tool keeps all its data in the database. When you switch it on again, everything is there. Tools that came with a new version start hidden and show a "New" badge until you have looked at them.

### Change the order of the tabs

In the Tools dialog, move a tool up or down with the buttons next to it. They work with the keyboard. The keyboard shortcuts (`Alt` + digit) belong to the tool, not to its place, so they do not change when you reorder.

### Start with a starter set

Starter sets switch on several tools at once. You see them on the welcome page and in the Tools dialog: **Writer** (Notebook, Drawing), **Planner** (Todos, Calendar, Notebook), **Developer** (Code, Todos, Notebook), and **Everything**. A set replaces the current choice, and no data is deleted.

### Give the pages and the list more room

The binding between the two pages is a handle. Drag it to the left or right, or focus it with `Tab` and use the arrow keys (the left page grows and shrinks by 2 percent per press, 10 percent with `Shift`). `Home` and `End` go to the limits of 30 and 70 percent, and `Enter` or a double click goes back to half and half. The list of items on the right page has a handle on its bottom right corner for the height: drag it, or use `↑` and `↓`, `Home`, `End`, and `Enter` to reset. Each tool remembers its own choice in this browser. On a narrow screen, where one page shows at a time, there is no handle.

### Add an item from any tool

1. Press `Alt` + `Q`, or choose **Quick add** in the header of the left page.
2. Choose what to add: **Note**, **Todo**, or **Event**. Only kinds from tools you show are offered.
3. Fill in the fields and choose **Add** (in a single-line field, `Enter` does the same).

A todo takes an optional due date. An event takes a day (today if you leave it empty) and a time. For more fields, open the item in its own tool.

### Search across tools

Press `Alt` + `S`, or choose **Search all tools**. The buttons show their shortcut in a tooltip, and `?` lists all shortcuts. Every word you type must match, case does not matter, and what you type is plain text, not a pattern. The search covers notes, drawing and todo titles, code, events, and links with their notes and collections. Each tool shows up to six results and a line such as "and 3 more in Todos". Choosing a result opens its tool with the item selected.

### Give a todo a due date, or take it away

In Todos, use the date field next to the todo. Clearing the field removes the due date. Todos without a date stay below the dated ones.

### Change the length of an event

Find the event in the Calendar's right page and change its start time and its end time (**Ends**). An end needs a start and must be later than it. If you enter something else, the app tells you why and keeps the old value. Clearing the start makes the event an all-day event and removes the end.

### Save a link

1. Open **Links** and paste the address into the first field. The line below tells you right away whether it is a valid address.
2. Optionally add a title, a collection, and a note. Without a title the host name is used.
3. Choose **Save link**.

The collection stays filled in so you can save several links into the same one. Only `http://` and `https://` addresses are accepted.

### Start the app from a desktop icon (Windows)

`scripts/start-organizeme.ps1` starts the backend and the frontend in two minimised windows, if they are not running yet, and opens the app in your browser. `scripts/organizeme.ico` is an icon with the letters OM. To make the shortcut, right-click the desktop, choose **New**, **Shortcut**, and enter:

```
powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "C:\Organizer\scripts\start-organizeme.ps1"
```

Adjust the path to where you cloned the project. Then open the shortcut's **Properties**, choose **Change Icon**, and select `scripts/organizeme.ico`. To stop the app, close the two minimised windows. `python scripts/make-icon.py` draws the icon again (it needs Pillow).

### Use the app on another port

If the backend should not run on port 3001, start it with a different port and tell the frontend where it is:

```bash
cd backend
PORT=4000 npm start                       # on Windows PowerShell: $env:PORT=4000; npm start
```

```bash
# frontend/.env.local
VITE_API_BASE=http://localhost:4000
```

Restart the frontend afterwards. See [Configuration](#configuration) for every setting.

### Back up your diary

1. Stop the backend.
2. Copy `backend/entries.db`, and `entries.db-wal` and `entries.db-shm` if they exist, to a safe place.

To restore, stop the backend and copy the files back. The database files are excluded from Git on purpose.

### Start over with a new diary

Stop the backend and move `backend/entries.db` (and its `-wal` and `-shm` files) away. The next start creates an empty diary and shows the welcome page. Do this only after a backup.

### Add a new tool to the code

See [Adding a tool](CONTRIBUTING.md#adding-a-tool) in the contributing guide. A tool describes itself in a manifest, so the book, the Tools dialog, quick add, and search pick it up from the registry.

### Run the tests

```bash
cd backend && npm test                          # API and server tests
cd frontend && npm test                         # unit and component tests
cd frontend && npm run test:e2e                 # browser tests in Chromium
cd frontend && npm run test:e2e:production      # smoke tests against the built app
cd frontend && npm run test:e2e:browsers        # core browser tests in Firefox and WebKit
```

[tests.md](tests.md) lists what each suite covers and how to install the browsers.

---

## Reference

### Tools

| Tool | Tab shortcut | Stores | Starts |
|---|---|---|---|
| Notebook | `Alt` + `1` | Entries in rich text or Markdown | shown |
| Drawing | `Alt` + `2` | Drawings as strokes and pictures, with a preview PNG | shown |
| Todos | `Alt` + `3` | Todos with an optional due date | shown |
| Code | `Alt` + `4` | Snippets in ten languages | shown |
| Calendar | `Alt` + `5` | Events with optional time and end time | hidden |
| Links | `Alt` + `6` | Web addresses with a note and a collection | hidden |

A shortcut stays with its tool, whatever the place of its tab. A hidden tool ignores its shortcut.

### Keyboard shortcuts

| Keys | Action |
|---|---|
| `Alt` + `1` to `6` | Open the tool with that number |
| `Alt` + `N` | New item in the current tool (Todos: jump to the new-todo field, Links: jump to the address) |
| `Alt` + `Q` | Quick add |
| `Alt` + `S` | Search all tools |
| `?` | List the shortcuts (not while you type in a text field). The **?** button on the cover does the same |
| `Esc` | Close the open dialog |

Calendar month grid, once it has the focus:

| Keys | Action |
|---|---|
| Arrow keys | Move by a day or a week |
| `Home`, `End` | First or last day of that week |
| `PageUp`, `PageDown` | Previous or next month |

The handles between the pages and under the list of items, once they have the focus:

| Keys | Action |
|---|---|
| `←`, `→` (pages), `↑`, `↓` (list) | Move by a small step. `Shift` makes the step of the pages five times bigger |
| `Home`, `End` | The smallest or the largest size |
| `Enter` | Back to the automatic size |

Ctrl shortcuts are not used because browsers reserve `Ctrl` + digits and `Ctrl` + `N`. While a dialog is open, the shortcuts are off.

### Todo filters and due status

| Filter | Shows |
|---|---|
| All | Every open todo, dated ones first, soonest first |
| Today | Open todos due today |
| Overdue | Open todos due before today |

Each filter shows how many todos it has, for example "Overdue 1". A line above the list explains the order as soon as one todo has a due date.

A due chip always carries an icon and text ("Overdue, Dec 9", "Today", "Dec 20"), never only a colour. Done todos do not count as overdue.

### Calendar views

| View | Shows |
|---|---|
| Month | A grid of days with a dot on days that have events |
| Week | Seven days, each with its events in time order |
| Agenda | The next events as a list, up to 40, grouped by day. Today and tomorrow are named ("Today, Friday, December 11") |

The chosen view is kept in the browser. Event lengths are written as in "09:00 to 10:00, 1 h", and all-day events as "All day".

### REST API

The backend serves JSON on `http://localhost:3001` (see [Configuration](#configuration)). It has no authentication.

Every collection supports `GET /<name>`, `POST /<name>`, `PUT /<name>/:id`, and `DELETE /<name>/:id`. `GET` returns an array, `POST` returns the stored item, `PUT` and `DELETE` return `{ "success": true }`. Ids are generated on the server. Updating or deleting an id that does not exist also answers success.

| Collection | Fields | Checked on input |
|---|---|---|
| `entries` | `title`, `content`, `mode` (`richtext` or `markdown`) | no |
| `drawings` | `title`, `data` (JSON text: version, canvas size, strokes, pictures, preview PNG; `''` for an empty drawing. Older drawings hold a PNG data URL and still open) | no |
| `todos` | `title`, `done`, `due` (optional, `YYYY-MM-DD`) | `due` only |
| `snippets` | `title`, `code`, `language` | no |
| `events` | `title`, `date`, `time`, `end_time`, `note` | yes |
| `links` | `title`, `url`, `note`, `collection` | yes |

A request body can be up to 10 MB. The older collections limit a `title` to 200 characters and `content` (entries) and `code` (snippets) to 200,000; more is refused with `400`. Unknown routes answer `404`. Every route checks its input and answers `400` with `{ "error": "…" }`. Updating an id that does not exist answers `404`, deleting one answers success.

```bash
curl -X POST http://localhost:3001/todos \
  -H "Content-Type: application/json" \
  -d '{"title": "Water the plants", "due": "2026-12-24"}'
```

```json
{ "id": "…", "title": "Water the plants", "done": 0, "due": "2026-12-24", "created_at": "2026-12-11 18:47:03" }
```

#### Todos

| Field | Rule |
|---|---|
| `title` | Required, up to 200 characters |
| `done` | `0` or `1` |
| `due` | Optional. `null`, an empty string, or no value means no due date. Otherwise a real day written `YYYY-MM-DD`. A `PUT` without `due` clears it |

`GET /todos` returns the newest first, as the other collections do. The app sorts the open todos by due date itself.

#### Events

| Field | Rule |
|---|---|
| `title` | Required, up to 200 characters, trimmed |
| `date` | Required, a real day written `YYYY-MM-DD` (leap years are respected) |
| `time` | Optional, `HH:MM`. No time means an all-day event |
| `end_time` | Optional, `HH:MM`. Needs a `time` and must be later than it |
| `note` | Optional text, up to 5000 characters |

`GET /events` lists by date, all-day events first within a day, then by time.

#### Links

| Field | Rule |
|---|---|
| `url` | Required, up to 2000 characters, an `http` or `https` address with a host name, without spaces, user name, or password. Stored as the URL parser writes it, for example `https://example.org/` |
| `title` | Optional, up to 200 characters. Defaults to the host name |
| `note` | Optional text, up to 5000 characters |
| `collection` | Optional name, up to 60 characters, trimmed |

Addresses such as `javascript:…`, `data:…`, `file:…`, `blob:…`, `mailto:…`, and `ftp://…` are refused with `400`.

#### Settings

`GET /settings` returns the saved settings, `{}` for a new diary. `PUT /settings` saves them. `DELETE /settings` forgets them, so the next start looks like a new diary (the content stays).

The only setting today is `tools`:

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

| Field | Meaning |
|---|---|
| `order` | Every tool the user has, in the order of the tabs |
| `enabled` | The tools shown as tabs. At least one, and all of them also in `order` |
| `seen` | The tools whose "New" badge is gone |
| `welcomed` | Whether the welcome page was shown |

The API checks the shape of the settings, not the names of the tools. Unknown ids are ignored by the app, and tools the saved settings do not know join as hidden and new. Invalid settings are answered with `400`.

### Configuration

| Variable | Used by | Description | Default |
|---|---|---|---|
| `PORT` | backend | Port of the API | `3001` |
| `DB_PATH` | backend | Location of the SQLite file | `backend/entries.db` |
| `VITE_API_BASE` | frontend | Address of the API | `http://localhost:3001` |

The frontend dev server uses port `5391` (`frontend/vite.config.js`) and stops with an error when it is taken.

### Where data is stored

| What | Where |
|---|---|
| Entries, drawings, todos, snippets, events, links, and the tool choice | SQLite file `backend/entries.db` |
| Book size and display preferences such as the active tool, day or night mode, and the entry font | Local storage of your browser (`organizeme-ui`) |
| The calendar view | Local storage (`organizeme-calendar-view`) |
| A copy of the tool choice, used while the server is slow or away | Local storage (`organizeme-tools`) |

Older databases are upgraded when the backend starts: tables and columns that are missing are added, and nothing is removed.

### Accessibility

- Text meets WCAG AA contrast (4.5 : 1) in day and night mode, for every tool colour. The colours are checked by tests.
- Controls have names for screen readers, and every focusable control shows a focus ring.
- Status changes (saving, added, no results) are announced in live regions.
- Animations stop with `prefers-reduced-motion`.
- Dialogs keep the keyboard inside, close with `Esc`, and return the focus to where it was.
- Nothing is done by dragging alone.
- An automatic axe scan covers every tool in day mode, night mode, and on a narrow screen.

### Project structure

```
OrganizeMe/
├── backend/           Express API with SQLite
├── docs/              Plans, screenshots for the README, screenshots of the tests
└── frontend/          Vue 3, Vite, Pinia
    └── src/
        ├── App.vue         Book layout, tabs, shortcuts, design tokens
        ├── components/     Shared UI: dialogs, save status, item list, empty state
        ├── composables/    Save status, dialog state, focus trap, size of pages and lists
        ├── modules/        One folder per tool: components, services, stores, manifest
        │   └── registry.js The list of tools and starter sets
        ├── stores/         Settings (which tools are shown)
        ├── styles/         book.css: cover, pages, tabs
        └── utils/          API client, debounce, dates, address check, search
```

---

## Explanation

### Why everything stays on your computer

OrganizeMe is a diary. It writes to a SQLite file next to the backend, needs no account, and asks no other website for anything: fonts are bundled, links are never fetched, and a browser test fails if the app talks to another host. For the same reason there is no sync with Google or Outlook calendars. It would need an account and the cloud, and that is the opposite of the idea. The price is that the diary lives on one machine, so [backing it up](#back-up-your-diary) is your job.

### Why hiding a tool never deletes anything

The tool choice is a view, not a data operation. When you hide Todos, the table stays as it is, and switching the tool on again brings every todo back. Deleting is a separate act that always asks first. This also makes upgrades safe: a new version can add a tool, and it starts hidden with a "New" badge, so an existing diary looks the same until you decide otherwise.

### Why the choice is stored in the database

With the tool choice in the database, the diary looks the same in every browser you open it with. The browser keeps a copy only to show the right tabs while the server is slow or away, and the server wins when it answers. As with all data, the last save wins if you open the diary in two tabs.

### Why dates are plain text

An event on "March 5" must stay on March 5 wherever you open the diary. Dates are written `YYYY-MM-DD` and times `HH:MM`, with no time zone, and the app never converts them through a time zone. Weekday maths uses UTC only as a calendar, never for "today". Tests run the calendar in Auckland, Los Angeles, Kiritimati, and Pago Pago to keep this true.

### Why a link can never run code

A saved address becomes a clickable link only if it is a valid `http` or `https` address. The backend refuses everything else, and the frontend checks again before it makes a link, so even a damaged row in the database is shown as plain text. Links open in a new tab with `rel="noopener noreferrer"`, so the opened page has no handle on the diary. Addresses with a user name or password are refused, because that is how addresses are disguised and a password has no place in a link.

### Why every tool is a manifest

`App.vue` knows no tool by name. It reads the registry, and each tool describes itself: its label, shortcut, colour tokens, two lazily loaded pages, its store, and what it shows in headings and counts. Quick add and search work the same way: a tool that offers `quickAdd` or `search` takes part, and one that does not is simply left out. This is why adding the calendar and the links tool did not change the shell, and why the tabs, the Tools dialog, the welcome page, and the tests find a new tool by themselves. The checklist is in [CONTRIBUTING.md](CONTRIBUTING.md#adding-a-tool).

### Why updating an unknown id answers 404 but deleting one does not

Every route checks what it receives. A missing title, a value that is not text, or a body that is not an object answer `400` with a message, and an update of an item that is not there answers `404`. Without the `404` an edit would be lost silently, for example when the item was deleted in another tab. Deleting an unknown id answers success on purpose: a second click or a retry then does no harm. A title may be empty, because the app shows it as "Untitled". An update must send the text of the item too, so that leaving it out can not wipe the item.

### Why the text of a note is cleaned before it is shown

A note is shown as HTML, so that bold text, lists, tables, and links appear as written. Rich text is stored as HTML and Markdown is turned into HTML. Both go through DOMPurify (`frontend/src/utils/sanitize.js`) before they are shown. Formatting stays. Scripts, frames, event handlers such as `onerror`, and `javascript:` links are removed. Titles, todos, events, links, and search results never need this, because they are shown as plain text. The cleaning protects against a note that was pasted from a web page and against a damaged database. The browser tests for this are in [`html-safety.spec.js`](tests.md#what-the-browser-tests-cover).

### Why the title and the switches sit on the cover

The title and the switches (handwriting or easy-read, shortcuts, day or night) are part of the book, on the leather above the pages. This gives the pages the full height and lets the book use the whole width of the window: it is as wide as the window minus the space for the tabs, and no longer stops at 1500 px. Everything on the cover uses a light colour (`--on-cover`) because the leather is dark brown. The title has more than 7:1 contrast, which is the level for the best readability, and the focus ring on the cover is light as well, because the usual brown ring would disappear on brown. Tests check both, see [Design rules as tests](tests.md#design-rules-as-tests).

### Why the sizes are remembered in the browser

The share of the left page and the height of the list are about the screen of one computer, like the size of the book. So they are stored in the browser (`organizeme-layout` in local storage), not in the diary database, and a backup of the diary does not carry them to another screen. Each tool has its own values, because a drawing and a note need different room. A stored value that makes no sense is ignored, and the book starts at half and half. See [Resizing](tests.md#what-the-browser-tests-cover) in the tests.

### Why the design rules are tests

The look (a leather book, warm colours, handwriting font) is easy to damage with one careless colour. The design tokens are read by tests that calculate the contrast of every pair in day and night mode and fail with the name of the pair. A new tool needs four colour tokens, and the test picks them up from the registry on its own. See [Design rules as tests](tests.md#design-rules-as-tests).


## Drawing

The Drawing tool keeps what you draw as objects, not as pixels. Strokes and inserted pictures stay separate, so you can change a picture after you placed it.

**How to draw.** Choose the pen or the eraser, a colour, a brush size from 1 to 50, and the end of the line (flat, round or square). The eraser cuts ink out of the strokes below it. **Clear canvas** asks first.

**How to add a picture.** Choose **Insert image**. The picture lands in the middle of the canvas, at most half its size. Drag it to move it. Drag a handle on its frame to resize it, or the round handle above it to turn it. **Remove selected image** takes it away; it appears only while a picture is selected. Click the paper to let go of the picture.

**How to change the canvas size.** Drag the striped handle in the lower right corner of the canvas. With the keyboard, focus the handle and press the arrow keys (20 pixels a step, 100 with `Shift`). The size is between 200 and 4000 pixels and is saved with the drawing. Strokes and pictures are not changed.

**How to download.** **Save as PNG** downloads the canvas as an image.

**What is saved.** Each change is saved after a short pause, together with a small preview picture that the gallery shows. A drawing from an older version opens as one picture on the canvas; it is converted to the new format the first time you change it. Pictures bigger than 1600 pixels are scaled down when you insert them. Only pictures embedded in the drawing are loaded, never a web address.

## Closing the book

The corner at the bottom left of the book closes it. The closed book is one front cover: plain brown leather with a rough surface and ORGANIZEME in capitals in the middle, half as wide as the open book. The pages, the binding and the tabs are hidden, and the keyboard and screen readers cannot reach them while the book is closed. Click the cover, or press `Enter` or `Space` on it, to open the book again. Everything is as you left it: the open tool, the size of the book and the position of the binding. The closed state is not saved, so the book is open after a reload. The narrow layout has no corner.
