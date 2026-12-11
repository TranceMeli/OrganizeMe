# Plan: choose your tools

Users decide which tools appear as tabs in their diary. This plan describes the rebuild step by step, in the order in which it can be done safely. Each phase ends in a working app with a green test suite, so it can be committed on its own.

## What has been decided

| Topic | Decision |
|---|---|
| Hiding | A hidden tool keeps all its data. Nothing is deleted. |
| Where the choice is stored | In the database, so it survives a new browser or device. A copy stays in the browser as a fallback. |
| Tools | Notebook, Drawing, Todos, Code, plus two new tools: **Calendar** and **Links**. Habits is not planned. |
| First start | A welcome page lets the user pick tools before the first entry. |
| Existing diaries | They skip the welcome page and keep their four tools. |
| More tools later | Adding a tool must not mean editing `App.vue`. |

### Assumptions to confirm

These follow the mockup. Each can be changed cheaply before the phase that uses it.

1. **Shortcuts are fixed per tool:** Notebook `Alt+1`, Drawing `Alt+2`, Todos `Alt+3`, Code `Alt+4`, Calendar `Alt+5`, Links `Alt+6`. They do not change when tabs are reordered or hidden.
2. **The entry point is a "Tools" tab** at the bottom of the tab column, with an overflow tab "+N more" when more than six tools are on.
3. **"New" badges** show in the dialog for tools the user has not seen yet.
4. **The welcome page preselects Notebook and Todos.**
5. **Calendar version 1** has events with a title, a date and an optional time and note. No repeating events, no reminders, no sync with other calendars.
6. **Links version 1** has a title, an address, a note and a collection. The app never fetches page titles or icons, so it still talks only to its own server.

## Overview

| Phase | Result | Size | Depends on |
|---|---|---|---|
| 0 | Baseline recorded | S | |
| 1 | Tool registry, no visible change | M | 0 |
| 2 | Settings in the database | M | 0 |
| 3 | Settings in the frontend, only enabled tools load | M | 1, 2 |
| 4 | The tools dialog and the new tab column | L | 3 |
| 5 | Welcome page | M | 3, 4 |
| 6a | Calendar tool | L | 1, 3 |
| 6b | Links tool | M | 1, 3 |
| 7 | Documentation and release | S | all |

Phases 1 and 2 can run in parallel. Phases 5, 6a and 6b can run in parallel once phase 4 is done.

---

## Phase 0: baseline

**Goal:** know exactly what "unchanged" means.

- [x] Create a branch `feature/tool-selection`.
- [x] Run every suite and note the counts: backend, unit, Chromium, production, Firefox, WebKit.
- [x] Take reference screenshots with `npm run test:e2e` (`docs/tests/`), so later phases can compare by eye.
- [x] Note the size of the first page's JavaScript (about 5.1 MB today), because phase 1 should reduce it.

**Done when:** all suites are green and the numbers are written down.

**Result (done):** backend 38, unit 355, Chromium 127, production 11, Firefox 62, WebKit 61 (1 skipped). The first page loaded about 5.1 MB of JavaScript.

---

## Phase 1: tool registry

**Goal:** `App.vue` no longer knows the four tools by name. Nothing changes for the user.

Today `App.vue` hard-codes the tool list, the tab positions, the shortcuts, the page headings, and the static imports of all eight components, including Monaco.

- [x] **Describe a tool in one place.** Add `frontend/src/modules/<tool>/index.js` for each tool with: `id`, `label`, short label for the narrow page switch, icon path, colour token name, shortcut key, `components` (left and right page, loaded lazily), `useStore`, `count()`, `create()`, `headings()` (left title, right title, count text), and `empty` (headline, text, action).
- [x] **Add `frontend/src/modules/registry.js`** exporting the list of all tools in their default order and a lookup by id.
- [x] **Move the Todo shortcut hack into the tool.** `create()` of the todo tool focuses its input, instead of `App.vue` calling `querySelector('.new-input')`.
- [x] **Rewrite `App.vue` to loop over the registry:** tabs, current page, headings, empty state. Tab height comes from the index (`top = 40 + index * 52`) instead of fixed numbers.
- [x] **Make the shortcut handler generic:** `Alt+<key>` looks up the tool in the registry.
- [x] **Load components lazily** with `defineAsyncComponent`. Monaco then loads only when the Code tool opens. Show the skeleton while a page loads.
- [x] **Keep colours as CSS tokens in `App.vue`.** The registry stores only the token name (`--tool-<id>`, `--tool-<id>-hover`, day and night). A new tool adds four tokens there.
- [x] **Registry contract test** (`tests/unit/registry.test.js`): ids are unique, shortcuts are unique, every field is present, every colour token exists in `App.vue` for day and night, every tool has an icon and an empty state.
- [x] **Make the design-rules test read the tool list from the registry** instead of a fixed `['notebook', 'drawing', 'todo', 'code']`, so every future tool is contrast-checked automatically.
- [x] Adjust `App.test.js` where it relied on the old structure.

**Tests:** all existing tests stay green, with the unit test changes above. The production size budget test gets a lower limit once Monaco leaves the first page.

**Done when:** the screenshots look the same as in phase 0, the first page loads clearly less JavaScript, and `App.vue` contains no tool names.

**Result (done):** unit 374 (19 new tests for the registry contract), Chromium 127 and production 12 (one new test) all green. The first page with the notebook open now loads well under 1 MB of JavaScript instead of 5.1 MB. Monaco and highlight.js are downloaded only when the Code tool opens, which a new production test pins down. Firefox and WebKit are run again at the end of phase 4.

Notes from the work:

- `defineAsyncComponent` unwraps `default` only when the module has `__esModule`. The `App.test.js` stubs needed it.
- The pages of a tool now load on first use, so tests that open a tool wait with `flushPromises()` before looking for its page.
- The per-tool colour rules in `book.css` are gone. `App.vue` sets `--tool` and `--tool-strong` inline from the tool id.

---

## Phase 2: settings in the database

**Goal:** the backend stores which tools a user has, in which order, and whether the welcome page was shown.

- [x] **Table `settings`** with `key TEXT PRIMARY KEY` and `value TEXT NOT NULL` (JSON). One key, `tools`, holds `{ "order": [...], "enabled": [...], "welcomed": true }`.
- [x] **Routes `GET /settings` and `PUT /settings`.** `GET` answers `{}` when nothing is stored yet.
- [x] **Validation on `PUT`**, with status 400 and a short message: `order` and `enabled` are arrays of strings, `enabled` is a subset of `order`, at least one tool is enabled, no more than 50 entries, each id at most 40 characters. These are the first routes that validate input, so they set the pattern for later ones.
- [x] **The backend does not know the tool ids.** It checks the shape, not the names, so a new tool needs no backend change for its settings.
- [x] **Upgrade for existing diaries.** When `initDb()` finds no `tools` setting but at least one row in `entries`, `drawings`, `todos` or `snippets`, it writes the four original tools with `welcomed: true`. A new, empty database gets no row, which is what triggers the welcome page.
- [x] **Backend tests:** empty `GET`, `PUT` then `GET`, every validation rule, the settings survive a restart (`server.test.js` style), and the upgrade path for a database with data and for an empty one.
- [x] Add both routes to the API table in the README.

**Done when:** the new backend tests pass and the existing ones are unchanged.

**Result (done):** backend 71 tests (33 new), all green; the 38 old ones are untouched.

Notes from the work:

- `settings` also stores `seen` (the tools whose "New" badge is gone), because phase 4 needs it, and the checks accept it from the start.
- `DELETE /settings` was added. The browser tests need a way back to "new diary", and it is also the honest way to reset a diary without touching its content.
- `PUT /settings` writes all keys in one statement, so a request either saves everything or nothing.
- `initDb()` was rewritten with small promise helpers instead of nested callbacks; behaviour is unchanged.

---

## Phase 3: settings in the frontend

**Goal:** the app knows the user's tools, saves changes, and loads data only for enabled tools. There is still no new UI.

- [x] **`settingsService.js`**, built on the same `api()` helper, so a failed save shows "Couldn't save" with Retry like every other save.
- [x] **`settingsStore.js` (Pinia)** with `order`, `enabled`, `welcomed`, `loaded`. Getters: `enabledTools` (ordered, filtered through the registry). Actions: `load()`, `toggle(id)`, `move(id, direction)`, `applyPreset(name)`, `complete(ids)`.
- [x] **Rules inside the store, not only in the UI:**
  - the last enabled tool cannot be turned off
  - ids the registry does not know are ignored, so a removed tool never breaks the app
  - a tool that exists in the registry but not in the saved settings counts as new and starts disabled
  - changes are saved after a short delay, like the other stores
- [x] **Browser copy.** The last known settings are also written to the existing `organizeme-ui` storage entry and used when the request fails at start-up. If the browser blocks storage, the app still works.
- [x] **New start-up order in `App.vue`:** load settings first, then load data for the enabled tools only. The skeleton shows until settings are in. The existing "server unreachable" banner covers a failed load.
- [x] **Active tool fallback:** if the saved active tool is not enabled, use the first enabled one.
- [x] **Shortcuts and tabs** use `enabledTools` only.
- [x] **Tests:**
  - store: toggle, last-tool guard, move, presets, unknown ids ignored, new registry tool starts disabled, saves are debounced, a failed save reaches the save indicator
  - `App.test.js`: disabled tools make no request, have no tab and no shortcut, and the fallback tool opens
  - E2E: with a seeded `tools` setting of two tools, only two tabs exist and the other collections are never requested

**Done when:** the app behaves as before for a database that holds the four default tools, and a hand-edited setting hides tabs.

---

**Result (done):** unit 422 (was 374), backend 71, new Chromium spec `tools.spec.js` 14 tests, production suite 13, all green.

Notes from the work:

- The browser copy of the settings uses its own key `organizeme-tools`, not `organizeme-ui` as first planned, so a damaged copy cannot affect the other UI state.
- A diary without saved settings gets the tools marked `defaultOn` in their manifests; nothing is saved until the user chooses.
- Each tool loads its data once, when it is first shown; a failed load is forgotten so Try again repeats it.

## Phase 4: the tools dialog and the new tab column

**Goal:** users can change their tools in the app.

- [x] **Extract the focus trap** from `DialogHost.vue` into `useFocusTrap`, so the confirmation dialog and the tools dialog share it. Keep `DialogHost.test.js` green.
- [x] **`ToolsDialog.vue`:** one row per tool with icon, name, description, shortcut, "New" badge, Move up and Move down buttons, and a switch with `role="switch"`. Enabled tools come first, hidden ones below under "Not in your book". The last enabled switch is disabled, with a visible hint. Starter sets Writer, Planner, Developer and Everything sit at the top. The footer says "Saved in your diary database" and follows the real save status. "Done" closes.
- [x] **Starter set definitions** live in the registry file, as lists of ids, so tests can check that they only name real tools.
- [x] **Tab column:**
  - a "Tools" tab at the bottom edge opens the dialog
  - with more than six enabled tools, show five and a "+N more" tab that also opens the dialog
  - the active tab still shows its name, the others show a tooltip with name and shortcut
- [x] **"New" badge logic:** `seen` ids are part of the settings, so a badge disappears once the dialog has been opened with that tool listed.
- [x] **Narrow screens:** the tabs become a horizontally scrollable bottom bar with "Tools" at its end, and the dialog opens as a bottom sheet.
- [x] **Keyboard and accessibility:** Escape closes, the focus returns to the Tools tab, the dialog has a label and a description, the reorder buttons have names, and the switches report their state.
- [x] **Tests:**
  - component tests for the dialog: toggling, locking the last tool, moving, presets, "New" badge
  - E2E `tools.spec.js`: a change survives a reload (proof that it is in the database), reordering, the locked last tool, presets, a hidden tool's data is still there after turning it back on, shortcuts follow the enabled set, overflow with seven tools, bottom sheet on a narrow screen, night mode
  - add the dialog and the overflow state to `accessibility.spec.js`
  - screenshots for `tests.md`

**Done when:** the whole flow works with the mouse and with the keyboard only, and the axe scan reports no violations.

**Result (done):** unit 455, Chromium 158, production 13, Firefox 62, WebKit 61 (1 skipped, as before), all green. The dialog and the overflow state are in the axe scan (day, night, bottom sheet).

Notes from the work:

- `useFocusTrap` also returns the focus when a dialog is removed while open, which is how the tools dialog hands the focus back to the Tools tab.
- The overflow ("+N more") cannot be reached with four real tools, so a unit test with eight made-up tools covers it (`App.overflow.test.js`); a browser test follows once Calendar and Links exist.
- The "New" dot on the Tools tab was added: it shows while a tool exists that the diary has not looked at yet.
- The switches are a real `input type=checkbox role=switch` laid over the slider, so mouse, touch and keyboard all work.
- Starter sets only name tools that exist; Calendar and Links join them in phase 6.
- Screenshots in `docs/tests` were regenerated on purpose: the Tools tab is now part of every picture.

---

## Phase 5: welcome page

**Goal:** a new diary starts with a choice instead of four fixed tools.

- [x] **`WelcomePage.vue`** inside the book layout: a greeting on the left page with the starter sets, cards for every tool on the right page, and a "Start writing" button. Notebook and Todos are preselected. The tabs appear at the page edge while the user chooses.
- [x] **When it shows:** settings are loaded and `welcomed` is not true. Because of the upgrade in phase 2, only a database without any content ever sees it.
- [x] **Starting:** "Start writing" is disabled until one tool is picked. It saves the choice with `welcomed: true`, opens the first chosen tool, and the usual empty state invites the first entry.
- [x] **Server down at the first start:** the existing error banner and Try again apply. The page does not show an unsaved choice as saved.
- [x] **Narrow screens:** one page, cards in a single column.
- [x] **Tests:**
  - unit: cards toggle, presets replace the selection, Start is disabled with nothing selected
  - E2E: an empty database shows the welcome page, the choice creates the right tabs, a reload goes straight to the diary, and a database that already holds entries never shows it
  - axe scan for the welcome page, also narrow and at night
  - screenshots

**Done when:** a fresh install and an upgraded diary both behave as described.

**Result (done):** unit 470, backend 71, Chromium 171, production 13, Firefox 62, WebKit 61 (1 skipped, as before), all green. The welcome page passes the axe scan in day, night and narrow layout.

Notes from the work:

- While the welcome page is showing, the tab column is hidden instead of previewing the choice live; the choice becomes tabs when "Start writing" is pressed.
- If saving the first choice fails, the usual save indicator in the page header shows "Couldn't save" with Retry; the diary does not pretend it was stored.
- The E2E helper `resetData()` now leaves an existing diary with all four tools; `resetData({ newDiary: true })` gives one that shows the welcome page.
- The cards use the class `tool-card`: a plain `.card` collides with unscoped styles of the code and drawing pages.
- The dev server port is now 5174 (`frontend/vite.config.js`), because 5173 is taken on this machine.

---

## Phase 6a: Calendar

**Goal:** the first new tool built on the registry. It doubles as the check that adding a tool really is cheap.

**Backend**

- [x] Table `events`: `id`, `title`, `date` (ISO `YYYY-MM-DD`), `time` (optional `HH:MM`), `note`, `created_at`.
- [x] Routes `/events` (list, create, update, delete) in the same pattern as the others, with validation of `title` and `date`.
- [x] Backend tests: create, list sorted by date and time, update, delete, validation, a date that is not a date.

**Frontend**

- [x] `calendarService.js`, `calendarStore.js` (events, selected day, visible month, debounced saves).
- [x] **Left page, "December" and so on:** month grid with previous, next and today, the selected day highlighted, a dot on days with events, and a form to add an event for the selected day.
- [x] **Right page, "Agenda":** the events of the selected day, then the upcoming ones. Editing in place, delete with the confirmation dialog.
- [x] Manifest with icon, shortcut `Alt+5`, the colour tokens for day and night, headings, empty state, and a count of upcoming events.
- [x] **Keyboard:** arrow keys move through the grid, Enter selects, the grid has labels for screen readers ("Friday, December 11, 2 events").
- [x] **Edge cases:** month lengths and leap years, weeks starting on Monday, a time zone shift must not move a date (dates are plain strings, never `Date` objects in UTC).
- [x] **Tests:** unit for the store and the month maths, component tests, E2E `calendar.spec.js`, axe scan, contrast tokens through the registry test, screenshots.

**Result (done):** table `events` and `/events` with validation (backend tests 71 → 106). `modules/calendar/` holds `dates.js` (all date maths on plain strings, only `Date.UTC` internally), the service, the store, `CalendarEditor.vue` (month grid, `role="grid"`, roving focus, form) and `CalendarAgenda.vue`. The calendar starts hidden (`defaultOn: false`), has `Alt+5`, a plum accent for day and night, and is part of the Planner and Everything sets. Two deviations: edits save on `change` like the todos, so there is no debounce; and the calendar has no empty state, because the month with its form is the invitation. Unit tests 478 → 560, `calendar.spec.js` (time zones Auckland, Los Angeles, Kiritimati and Pago Pago, keyboard, narrow, night), axe scans in day, night and narrow.

**Done when:** Calendar can be hidden and shown like any other tool, and it passes every check the other tools pass.

---

## Phase 6b: Links

- [x] **Backend:** table `links` with `id`, `title`, `url`, `note`, `collection`, `created_at`. Routes `/links` with validation. **Only `http` and `https` addresses are accepted**, so a saved `javascript:` link can never run.
- [x] **Frontend:** service, store, manifest (icon, `Alt+6`, colour tokens, headings, empty state).
- [x] **Left page:** a form for address, title, note and collection, with the check that the address is valid shown before saving.
- [x] **Right page, "Collections":** collections as groups, links as rows that open in a new tab with `rel="noopener noreferrer"`.
- [x] **No outside requests:** the app does not load page titles or icons. The existing "only talks to its own server" test keeps proving it.
- [x] **Tests:** backend validation including the `javascript:` case, unit, component, E2E `links.spec.js`, axe scan, screenshots.

**Result (done):** table `links` and `/links` with validation (`javascript:`, `data:`, `file:` and other schemes, passwords in the address and spaces are refused; 162 backend tests). The frontend checks the same rules while typing (`utils/url.js`) and only turns a checked address into a link, so even a bad row in the database is shown as plain text. `modules/links/` has the store, `LinksEditor.vue` (form with a live address check) and `LinksList.vue` (collections, `target="_blank"` with `rel="noopener noreferrer"`). It starts hidden, has `Alt+6`, a green accent for day and night, search with a marked result, and no quick add (the address is the main field, which the quick-add dialog does not model). With six tools the book shows seven tabs without "+N more". Unit tests 697, Chromium suite 281.

**Done when:** a link opens safely and the privacy test still passes.

---

## Phase 6c: organizer improvements (from the UI/UX research)

Three changes that follow `organizer-ui-ux.md`. The look of the book stays the same; the new elements use the existing colour tokens and must pass the same contrast and axe checks.

**1. Todos with due dates**

- [x] Backend: optional `due` (`YYYY-MM-DD`) on todos, validated when present, existing diaries upgraded in place.
- [x] A date field next to the new-todo input and one per todo; open todos sorted by due date, undated ones after.
- [x] "Overdue" and "Today" marks with icon **and** text, never colour alone; filters All, Today, Overdue; the page heading counts overdue todos.
- [x] Tests: backend validation, store, components, E2E, axe.

**2. Calendar with duration and views**

- [x] Optional end time (`end_time`), shown as "09:00 to 10:00, 1 h"; an end before the start is refused.
- [x] Views Month, Week and Agenda with one switch, the choice remembered.
- [x] Tests as above.

**3. Quick add and search**

- [x] "Quick add" in the header of the left page, reachable from every tool: todo, event or note, created in the right tool.
- [x] "Search all tools" across the tools that are shown; results open in their tool.
- [x] Narrow screens: both in the bar below the book.
- [x] Tests as above.

**Result (done, all three):** todos have `due` (validated, upgraded in place), `DueChip` and filters; events have `end_time` and the calendar has Month, Week and Agenda views; quick add (`QuickAddDialog`, `Alt+Q`) and search (`SearchDialog`, `Alt+S`) work through two optional manifest entries, `quickAdd` and `search` plus `reveal`, so a new tool joins by describing itself. Narrow screens keep both buttons in the page header as icons with names. Backend tests 71 → 123, unit 478 → 643, Chromium suite 255 tests.

Not planned: synchronisation with Google, Outlook or Apple calendars. It would need an account and the cloud, which this diary deliberately does not have.

---

## Phase 7: documentation and release

- [x] **README:** feature list ("Choose your tools"), the new routes in the API table, the two new tools, the welcome page, and a note that hidden tools keep their data.
- [x] **tests.md:** new counts, the new spec files and screenshots, and updated known gaps. Remove the gap "unknown ids" only if it was fixed meanwhile.
- [x] **CONTRIBUTING.md: "Adding a tool"** with the checklist below.
- [x] Run all suites, including Firefox and WebKit (done locally on December 11, 2026). The CI workflow itself runs for the first time after the first push.
- [ ] Merge by phase or as one pull request, whichever is easier to review.

### Checklist for adding a tool

A tool is done when it has all of these:

1. A folder under `frontend/src/modules/<tool>/` with components, service, store and a manifest `index.js`.
2. An entry in the registry.
3. Four colour tokens in `App.vue` (day, day hover, night, night hover). The contrast test checks them automatically.
4. A backend table, routes with validation, and API tests.
5. An empty state, a count, headings, and a shortcut that no other tool uses.
6. Deletion through the confirmation dialog and saves through the save indicator.
7. Unit tests for the store and the components, an E2E spec, and an axe scan.
8. Screenshots, plus a row in the README and in `tests.md`.

---

## Risks

| Risk | What to do |
|---|---|
| Existing users see the welcome page | The upgrade in phase 2 writes their settings. Test it with a database that has data. |
| An extra request delays the first page | The settings request runs first and is tiny. The browser copy covers a slow or missing server. |
| Settings overwritten from a second tab | Same "last save wins" as the other data. It is already documented in `tests.md` and gets one more test. |
| Too many tabs for the book | Six visible, the rest behind "+N more". The minimum book height of 480 px is what sets the limit. |
| A tool is removed in a later version | Unknown ids in the saved settings are ignored. Its data stays in the database. |
| Lazy loading changes timing in the tests | Wait for the page, not for a timeout. The production suite catches load errors. |
| Backend validation differs from the older routes | The new routes validate, the old ones keep their behaviour. Aligning them is a separate task. |

## Out of scope for now

- deleting or exporting the data of a hidden tool
- user-defined tools or plug-ins
- repeating events, reminders, and calendar sync
- fetching page titles or icons for links
- a "replay welcome page" option
