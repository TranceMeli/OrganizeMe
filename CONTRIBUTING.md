# Contributing

Thanks for taking a look. This is a small personal project, so the process is light.

## Before you start

Open an [issue](https://github.com/TranceMeli/OrganizeMe/issues) for anything bigger than a typo or a small fix, so we can agree on the approach first.

## Set up

Follow [Installation](README.md#installation) and [Quick start](README.md#quick-start) in the README.

## Checking a change

Run the automated tests, see [tests.md](tests.md) for details:

1. `cd backend && npm test`
2. `cd frontend && npm test`
3. `cd frontend && npm run test:e2e`
4. `cd frontend && npm run test:e2e:production`
5. `cd frontend && npm run build`

Add or update a test with every change in behavior. A few things the tests cannot judge, so please also look at them yourself:

- Open every tool in day and night mode and check that the page looks right.
- Operate the changed part with the keyboard only.
- If you touched colors, the contrast tests tell you when a rule is broken; look at the result anyway.

The end-to-end tests use their own database. When you try the app by hand, use a separate one so your own notes stay untouched: in `backend`, run `DB_PATH=./test.db npm start` (PowerShell: `$env:DB_PATH='./test.db'; npm start`).

## Code style

- Follow the surrounding code: Vue single-file components with `<script setup>`, Pinia stores, and one folder per tool under `frontend/src/modules`.
- Colors, type sizes, and spacing come from the tokens at the top of the style block in `frontend/src/App.vue`. Avoid new literal values in components.
- Comment the reason, not the action. Explain constraints, workarounds, and non-obvious decisions, and delete commented-out code. Use `TODO(#issue):` with an issue number for open tasks.
- The user interface is in English.

## Adding a tool

Every tool describes itself in a manifest, and `App.vue` only works through the registry in `frontend/src/modules/registry.js`. A tool is complete when it has all of these:

1. A folder under `frontend/src/modules/<tool>/` with `components/`, `services/`, `stores/`, and an `index.js` manifest. Copy the manifest of an existing tool: `id`, `label`, `short`, `description`, `defaultOn`, `shortcut`, `icon`, the two lazily loaded pages, `useStore`, `load`, `count`, `create`, `headings`, and `empty`. A new tool should start hidden (`defaultOn: false`), so existing diaries are not changed.
2. An entry in `registry.js`.
3. Four colour tokens in `App.vue`: `--tool-<id>` and `--tool-<id>-hover`, for day and for night. The contrast tests pick the tool up from the registry on their own.
4. A shortcut digit that no other tool uses.
5. An empty state, deletion through the confirmation dialog, and saves through the save indicator.
6. A backend table and routes that check their input and answer `400` with `{ "error": "…" }`, with API tests. Add the table to `backend/db.js`, and a column to an existing table with `ALTER TABLE` so older databases are upgraded.
7. Optional manifest entries that join the tool to the shared features: `quickAdd` (`label`, `fields`, `create(store, values)`) for the quick add dialog, and `search(store, query)` with `reveal(store, id)` for the search. Leave them out if the tool does not fit.
8. Unit tests for the store and the components, an end-to-end spec, and an axe scan in day mode, night mode, and on a narrow screen.
9. Add the tool to `ALL_TOOLS` and to the cleanup list in `frontend/tests/e2e/helpers.js`.
10. A row in the README and in `tests.md`, and screenshots.

`tests/unit/registry.test.js` checks the contract and fails with a message that names the missing piece.

## Submitting

1. Fork the repository and create a branch.
2. Keep each pull request to one change.
3. Describe what changed and why, and mention how you checked it.
4. Update the README when behavior, commands, or settings change.
