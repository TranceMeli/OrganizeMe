<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { tools } from './modules/registry'
import { useSettingsStore } from './stores/settingsStore'
import DialogHost from './components/DialogHost.vue'
import ToolsDialog from './components/ToolsDialog.vue'
import QuickAddDialog from './components/QuickAddDialog.vue'
import SearchDialog from './components/SearchDialog.vue'
import ShortcutsDialog from './components/ShortcutsDialog.vue'
import WelcomePage from './components/WelcomePage.vue'
import BookCover from './components/BookCover.vue'
import SaveStatus from './components/SaveStatus.vue'
import EmptyState from './components/EmptyState.vue'
import PageSkeleton from './components/PageSkeleton.vue'
import { dialog } from './composables/useDialog'
import { SPLIT, getSplit, setSplit } from './composables/useLayoutPrefs'

const settings = useSettingsStore()

// Stores belong to the app instance, so they are created here from the registry, for every tool.
// Which of them are shown is up to the settings; the others stay empty and never ask the server.
const everyTool = tools.map(tool => ({ ...tool, store: tool.useStore() }))
const toolById = Object.fromEntries(everyTool.map(tool => [tool.id, tool]))

// The tools the user has chosen, in the order of their tabs
const modules = computed(() => settings.enabledIds.map(id => toolById[id]))

const STORAGE_KEY = 'organizeme-ui'
const MIN_W = 760
const MIN_H = 480
const NARROW_QUERY = '(max-width: 899px)'
// The tabs sit on the page edge, one below the other
const TAB_TOP = 84
const TAB_STEP = 56

function loadUi() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {} } catch { return {} }
}

const saved = loadUi()
const activeModule = ref(modules.value.some(m => m.id === saved.tool) ? saved.tool : modules.value[0].id)
const darkMode = ref(!!saved.dark)
const easyRead = ref(!!saved.easyRead)
const bookW = ref(saved.w || 0)
const bookH = ref(saved.h || 0)
const stageRef = ref(null)
const resizing = ref(false)
const loadError = ref(false)
const narrow = ref(false)
const page = ref('write')

function saveUi() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      dark: darkMode.value, easyRead: easyRead.value, tool: activeModule.value, w: bookW.value, h: bookH.value
    }))
  } catch { /* storage can be blocked, the app works without it */ }
}

// Falls back to the first tool for the moment between a change of the tools and the watcher below
const current = computed(() => modules.value.find(m => m.id === activeModule.value) ?? modules.value[0])
// `empty` is shown instead of the editor while the tool has no items
const showEmpty = computed(() => {
  const tool = current.value
  return tool.store.loaded && tool.empty && tool.count(tool.store) === 0
})

const today = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })

const headings = computed(() => current.value.headings(current.value.store))

// The book takes the colour of the active tool. Which tools exist is the registry's business,
// so the colour comes from tokens named after the tool id instead of from a rule per tool.
// The share of the left page. The welcome page and the narrow layout always use half and half.
const split = computed(() => getSplit(activeModule.value))
const bookStyle = computed(() => ({
  '--tool': `var(--tool-${activeModule.value})`,
  '--split-n': narrow.value || welcoming.value ? SPLIT.start : split.value,
  '--tool-strong': `var(--tool-${activeModule.value}-hover)`,
  ...(narrow.value ? {} : { width: bookW.value + 'px', height: bookH.value + 'px' })
}))

// More than six tools do not fit along the edge: five show, the rest sit behind "+N more".
// The open tool always keeps a tab of its own.
const MAX_TABS = 6
const tabTools = computed(() => {
  if (modules.value.length <= MAX_TABS) return modules.value
  const shown = modules.value.slice(0, MAX_TABS - 1)
  const open = modules.value.find(m => m.id === activeModule.value)
  if (open && !shown.includes(open)) shown[shown.length - 1] = open
  return shown
})
const moreCount = computed(() => modules.value.length - tabTools.value.length)

// A new diary has not been welcomed yet. Waiting for the settings keeps an existing diary from
// flashing the welcome page while they load.
const welcoming = computed(() => settings.loaded && !settings.welcomed)

function startDiary(ids) {
  if (!settings.complete(ids)) return
  activeModule.value = settings.enabledIds[0]
}

const toolsOpen = ref(false)
const quickOpen = ref(false)
const searchOpen = ref(false)
const shortcutsOpen = ref(false)
// The book can be closed with the corner at the bottom left. It always opens at the start.
const closed = ref(false)

const overlayOpen = computed(() => dialog.open || toolsOpen.value || quickOpen.value || searchOpen.value || shortcutsOpen.value)
// Quick add is offered while one of the shown tools can take a quick item
const canQuickAdd = computed(() => modules.value.some(tool => tool.quickAdd))

// A search result opens in its own tool, on the writing page
function openFromSearch(id) {
  searchOpen.value = false
  activeModule.value = id
  page.value = 'write'
}
const toolsTabRef = ref(null)
const openTools = () => { toolsOpen.value = true }
const tabTop = (index) => TAB_TOP + index * TAB_STEP

function fitToStage() {
  const el = stageRef.value
  if (!el) return
  bookW.value = Math.max(MIN_W, Math.min(2600, el.clientWidth - 132))
  bookH.value = Math.max(MIN_H, el.clientHeight - 40)
}

// The divider between the two pages: drag it, or use the arrow keys when it has the focus
const spreadRef = ref(null)
const KEY_STEP = 0.02
let splitDrag = false

function splitFromPointer(e) {
  const box = spreadRef.value.getBoundingClientRect()
  setSplit(activeModule.value, (e.clientX - box.left) / box.width)
}
function splitDown(e) {
  splitDrag = true
  resizing.value = true
  e.currentTarget.setPointerCapture(e.pointerId)
  splitFromPointer(e)
}
function splitMove(e) { if (splitDrag) splitFromPointer(e) }
function splitUp() { splitDrag = false; resizing.value = false }
function splitKey(e) {
  const tool = activeModule.value
  const step = e.shiftKey ? KEY_STEP * 5 : KEY_STEP
  const next = { ArrowLeft: split.value - step, ArrowRight: split.value + step, Home: SPLIT.min, End: SPLIT.max, Enter: SPLIT.start }[e.key]
  if (next === undefined) return
  e.preventDefault()
  setSplit(tool, next)
}

let drag = null

function gripDown(e) {
  drag = { x: e.clientX, y: e.clientY, w: bookW.value, h: bookH.value }
  resizing.value = true
  e.currentTarget.setPointerCapture(e.pointerId)
}

function gripMove(e) {
  if (!drag) return
  // The book is centred, so the width has to grow twice as fast as the pointer moves
  bookW.value = Math.max(MIN_W, Math.min(2600, drag.w + (e.clientX - drag.x) * 2))
  bookH.value = Math.max(MIN_H, Math.min(1800, drag.h + (e.clientY - drag.y)))
}

function gripUp() {
  drag = null
  resizing.value = false
}

// Each tool is loaded once, when it is first shown. A failed load is forgotten, so Try again repeats it.
const requested = new Set()

function ensureLoaded(tool) {
  if (requested.has(tool.id)) return Promise.resolve()
  requested.add(tool.id)
  return tool.load(tool.store).catch((err) => {
    requested.delete(tool.id)
    throw err
  })
}

async function load() {
  loadError.value = false
  try {
    // The settings come first: they decide which tools have anything to load
    await settings.load()
    await Promise.all(modules.value.map(ensureLoaded))
  } catch (err) {
    loadError.value = true
    console.error(err)
  }
}

// Alt plus the shortcut digit of a tool switches to it, Alt+N creates an item.
// Ctrl+digit and Ctrl+N are taken by the browser.
function onKeydown(e) {
  // "?" lists the shortcuts, unless the key is meant for a text field
  if (e.key === '?' && !e.altKey && !e.ctrlKey && !e.metaKey && !overlayOpen.value && !welcoming.value) {
    if (e.target.closest?.('input, textarea, select, [contenteditable], .monaco-editor')) return
    e.preventDefault()
    shortcutsOpen.value = true
    return
  }
  if (!e.altKey || e.ctrlKey || e.metaKey || overlayOpen.value || welcoming.value) return

  const target = modules.value.find(tool => e.code === `Digit${tool.shortcut}`)
  if (target) {
    e.preventDefault()
    activeModule.value = target.id
  } else if (e.code === 'KeyQ' && canQuickAdd.value) {
    e.preventDefault()
    quickOpen.value = true
  } else if (e.code === 'KeyS') {
    e.preventDefault()
    searchOpen.value = true
  } else if (e.code === 'KeyN' && current.value.store.loaded) {
    e.preventDefault()
    page.value = 'write'
    current.value.create(current.value.store)
  }
}

const narrowQuery = window.matchMedia(NARROW_QUERY)
const onNarrowChange = (e) => { narrow.value = e.matches }

// Start on the writing page whenever the tool changes, so the narrow layout never opens on a stale page
watch(activeModule, () => { page.value = 'write' })

// A tool that is hidden while it is open hands over to the first tool that is still shown
watch(() => settings.enabledIds, (ids) => {
  if (!ids.includes(activeModule.value)) activeModule.value = ids[0]

  // A tool that is switched on later has not been loaded yet
  if (!settings.loaded) return
  for (const id of ids) {
    ensureLoaded(toolById[id]).catch((err) => {
      loadError.value = true
      console.error(err)
    })
  }
})
watch([darkMode, easyRead, activeModule, bookW, bookH], saveUi)

onMounted(() => {
  narrow.value = narrowQuery.matches
  narrowQuery.addEventListener('change', onNarrowChange)
  document.addEventListener('keydown', onKeydown)
  if (!bookW.value || !bookH.value) fitToStage()
  load()
})

onBeforeUnmount(() => {
  narrowQuery.removeEventListener('change', onNarrowChange)
  document.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <div class="layout" :class="{ dark: darkMode, easy: easyRead, narrow, resizing }">


    <div v-if="loadError" class="load-error" role="alert">
      <div>
        <strong>Can't reach the server</strong>
        <p>Your notes are safe. Start the backend with <code>npm start</code> in the backend folder, then try again.</p>
      </div>
      <button @click="load">Try again</button>
    </div>

    <div class="stage" ref="stageRef">
      <div
        class="book"
        :class="{ closed }"
        :data-tool="activeModule"
        :style="bookStyle"
      >
        <!-- While the book is closed, nothing behind the cover can be reached with the keyboard or a screen reader -->
        <div class="book-inner" :inert="closed">
        <div class="ribbon"></div>

        <header class="cover-bar">
          <h1 class="app-title" :class="{ boxed: welcoming }">OrganizeMe</h1>

          <div class="topbar-controls">
            <div class="seg" role="group" aria-label="Entry text">
              <button :aria-pressed="!easyRead" @click="easyRead = false">Handwriting</button>
              <button :aria-pressed="easyRead" @click="easyRead = true">Easy-read</button>
            </div>

            <button v-if="!welcoming" class="help-btn" type="button" aria-label="Keyboard shortcuts" title="Keyboard shortcuts (?)"
                    aria-keyshortcuts="Shift+?" @click="shortcutsOpen = true">?</button>

            <div class="switch-group">
              <span class="switch-label">{{ darkMode ? 'Night' : 'Day' }}</span>
              <label class="switch">
                <input type="checkbox" v-model="darkMode" aria-label="Night mode" />
                <span class="switch-slider"></span>
              </label>
            </div>
          </div>
        </header>

        <div v-if="narrow && !welcoming" class="seg page-switch" role="group" aria-label="Page">
          <button :aria-pressed="page === 'write'" @click="page = 'write'">{{ current.short }}</button>
          <button :aria-pressed="page === 'list'" @click="page = 'list'">{{ headings.right }}</button>
        </div>

        <WelcomePage v-if="welcoming" @start="startDiary" />

        <div v-else ref="spreadRef" class="spread">
          <section class="pg" v-show="!narrow || page === 'write'">
            <header class="pg-head">
              <div>
                <h2>{{ headings.left }}</h2>
                <span class="pg-sub">{{ today }}</span>
              </div>
              <div class="pg-actions">
                <button v-if="canQuickAdd" class="pg-act" aria-label="Quick add" title="Quick add (Alt+Q)" aria-keyshortcuts="Alt+Q" @click="quickOpen = true">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"
                       stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
                  <span>Quick add</span>
                </button>
                <button class="pg-act" aria-label="Search all tools" title="Search all tools (Alt+S)" aria-keyshortcuts="Alt+S" @click="searchOpen = true">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"
                       stroke-linecap="round" aria-hidden="true"><path d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4" /></svg>
                  <span>Search</span>
                </button>
                <SaveStatus />
              </div>
            </header>
            <div class="pg-body">
              <PageSkeleton v-if="!current.store.loaded && !loadError" />
              <p v-else-if="loadError" class="pg-note">Nothing to show until the server is back.</p>
              <EmptyState
                v-else-if="showEmpty"
                v-bind="current.empty"
                @action="current.create(current.store)"
              />
              <component :is="current.left" v-else />
            </div>
          </section>

          <section class="pg right" v-show="!narrow || page === 'list'">
            <header class="pg-head">
              <h2>{{ headings.right }}</h2>
              <span class="pg-sub">{{ headings.count }}</span>
            </header>
            <div class="pg-body">
              <component :is="current.right" v-if="current.store.loaded && !showEmpty" />
            </div>
          </section>

          <div
            v-if="!narrow"
            class="divider"
            role="separator"
            aria-orientation="vertical"
            tabindex="0"
            aria-label="Resize the two pages"
            title="Drag to resize the pages, double-click to reset"
            :aria-valuenow="Math.round(split * 100)"
            :aria-valuemin="Math.round(SPLIT.min * 100)"
            :aria-valuemax="Math.round(SPLIT.max * 100)"
            @pointerdown="splitDown"
            @pointermove="splitMove"
            @pointerup="splitUp"
            @pointercancel="splitUp"
            @keydown="splitKey"
            @dblclick="setSplit(activeModule, SPLIT.start)"
          ></div>
        </div>

        <div class="edge"></div>

        <nav v-if="!welcoming" class="tabs" aria-label="Tools">
          <div
            v-for="(m, i) in tabTools"
            :key="m.id"
            class="tab-slot"
            :style="narrow ? null : { top: tabTop(i) + 'px' }"
          >
            <button
              class="tab"
              :class="{ active: m.id === activeModule }"
              :style="{ '--tab': `var(--tool-${m.id})`, '--tab-hover': `var(--tool-${m.id}-hover)` }"
              :aria-label="m.label"
              :aria-current="m.id === activeModule ? 'page' : null"
              :aria-keyshortcuts="`Alt+${m.shortcut}`"
              @click="activeModule = m.id"
            >
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor"
                   stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path :d="m.icon" />
              </svg>
              <span class="tab-label">{{ m.label }}</span>
            </button>
            <span v-if="m.id !== activeModule" class="tip" aria-hidden="true">{{ m.label }} · Alt+{{ m.shortcut }}</span>
          </div>

          <div v-if="moreCount" class="tab-slot" :style="narrow ? null : { top: tabTop(tabTools.length) + 'px' }">
            <button class="tab tab-tools" type="button" :aria-label="`${moreCount} more tools`" @click="openTools">
              <span class="tab-more" aria-hidden="true">+{{ moreCount }}</span>
              <span class="tab-label">more</span>
            </button>
            <span class="tip" aria-hidden="true">{{ moreCount }} more tools</span>
          </div>

          <div class="tab-slot tab-slot-tools">
            <button ref="toolsTabRef" class="tab tab-tools" type="button" aria-label="Choose tools"
                    aria-haspopup="dialog" @click="openTools">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor"
                   stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" />
              </svg>
              <span class="tab-label">Tools</span>
              <span v-if="settings.unseenIds.length" class="tab-dot" aria-hidden="true"></span>
            </button>
            <span class="tip" aria-hidden="true">
              Tools<template v-if="settings.unseenIds.length"> · {{ settings.unseenIds.length }} new</template>
            </span>
          </div>
        </nav>

        <div
          v-if="!narrow"
          class="grip"
          title="Drag to resize, double-click to fit the window"
          @pointerdown="gripDown"
          @pointermove="gripMove"
          @pointerup="gripUp"
          @pointercancel="gripUp"
          @dblclick="fitToStage"
        >
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor"
               stroke-width="2" stroke-linecap="round" aria-hidden="true">
            <path d="M20 14v6h-6M4 10V4h6M20 20L14 14M4 4l6 6" />
          </svg>
        </div>
        </div>

        <button
          v-if="!narrow && !closed"
          class="fold"
          type="button"
          aria-label="Close the book"
          title="Close the book"
          @click="closed = true"
        >
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor"
               stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M4 5.5C6.5 4 9.5 4 12 5.5 14.5 4 17.5 4 20 5.5V19c-2.5-1.5-5.5-1.5-8 0-2.5-1.5-5.5-1.5-8 0z" />
          </svg>
        </button>

        <Transition name="cover">
          <BookCover v-if="closed" @open="closed = false" />
        </Transition>
      </div>
    </div>

    <DialogHost :tool="activeModule" />
    <ToolsDialog v-if="toolsOpen" :accent="activeModule" @close="toolsOpen = false" />
    <QuickAddDialog v-if="quickOpen" :accent="activeModule" @close="quickOpen = false" />
    <ShortcutsDialog v-if="shortcutsOpen" :accent="activeModule" @close="shortcutsOpen = false" />
    <SearchDialog v-if="searchOpen" :accent="activeModule" @close="searchOpen = false" @open="openFromSearch" />

  </div>
</template>

<style>
/* Design tokens: leather diary "Cognac", Caveat for headings and entries, Nunito for the interface.
   Colours were checked against WCAG: text 4.5:1, controls and borders of inputs 3:1.
   --gray-border only draws decoration (ruled lines, dividers); --field-border outlines controls. */
.layout {
  --gray-bg:      #F8F1E3;
  --gray-card:    #FBF5E8;
  --gray-border:  #E8DCC4;
  --field-border: #958262;
  --white:        #FFFBF2;
  --text:         #33291F;
  --muted:        #6B5B47;
  --spine:        #EADFC6;
  --raised:       #FFFBF2;
  --raised-border: #CBBB9B;

  --cover:      #5A3B2A;
  --cover-edge: #3B2619;
  --stitch:     #D2A86E;
  --on-cover:   #FFF3DC;
  --ribbon:     #A63D2F;
  --desk:       #EFE7DA;

  --danger:      #B03A2E;
  --danger-fill: #A63D2F;
  --on-danger:   #FFFBF2;
  --success:     #1F6A41;

  --tool-notebook: #8C5A2B;
  --tool-drawing:  #B24A32;
  --tool-todo:     #8F5F0E;
  --tool-code:     #4F6D7A;
  --tool-calendar: #7A4A62;
  --tool-links:    #3F6B5A;
  --tool-notebook-hover: #744A22;
  --tool-drawing-hover:  #94392A;
  --tool-todo-hover:     #75500B;
  --tool-code-hover:     #405A66;
  --tool-calendar-hover: #633B4F;
  --tool-links-hover:    #2F5D4C;
  --on-accent: #FFFBF2;

  /* Type scale in rem so browser zoom and font settings are respected */
  --fs-cap:  0.75rem;
  --fs-sm:   0.875rem;
  --fs-body: 1rem;
  --font:      'Nunito', system-ui, sans-serif;
  --font-hand: 'Caveat', cursive;

  /* Entry text: handwriting by default, Nunito in "Easy-read" mode */
  --font-entry: var(--font-hand);
  --fs-entry:   1.5rem;
  --lh-entry:   2rem;

  --control-h: 2.5rem;
  --radius-card: 16px;
  --radius-btn:  10px;
  --radius-tab:  8px;
  --radius-sm:   6px;
}

.layout.easy {
  --font-entry: var(--font);
  --fs-entry:   1rem;
  --lh-entry:   1.75rem;
}

.layout.dark {
  --gray-bg:      #2B2723;
  --gray-card:    #302B26;
  --gray-border:  #403A33;
  --field-border: #857A6B;
  --white:        #352F29;
  --text:         #EFE6D6;
  --muted:        #B4A794;
  --spine:        #221E1A;
  --raised:       #3B342D;
  --raised-border: #5A5046;

  --cover:      #3F2A1E;
  --cover-edge: #24170F;
  --on-cover:   #FFF3DC;
  --desk:       #151311;

  --danger:      #FF8A7A;
  --danger-fill: #FF8A7A;
  --on-danger:   #2A0E0A;
  --success:     #7FD3A0;

  /* Fixed tints instead of runtime colour mixing, so every value stays reviewable */
  --tool-notebook: #B8997C;
  --tool-drawing:  #CF8F80;
  --tool-todo:     #C9A871;
  --tool-code:     #92A4AD;
  --tool-calendar: #C79BB3;
  --tool-links:    #8FC3AE;
  --tool-notebook-hover: #C7AD93;
  --tool-drawing-hover:  #DBA79B;
  --tool-todo-hover:     #D6BC8E;
  --tool-code-hover:     #A9B8BF;
  --tool-calendar-hover: #D6B1C6;
  --tool-links-hover:    #A5D1BF;
  --on-accent: #1C150F;
}

* { box-sizing: border-box; margin: 0; padding: 0; }

body { font-family: 'Nunito', system-ui, sans-serif; }

.layout {
  display: flex;
  flex-direction: column;
  height: 100vh;
  background: var(--desk);
  color: var(--text);
  font-family: var(--font);
  font-size: var(--fs-body);
  line-height: 1.5;
}

.layout.resizing { user-select: none; }

.app-title {
  font-family: var(--font-hand);
  font-size: 2.25rem;
  font-weight: 600;
  line-height: 1;
  color: var(--on-cover);
}

/* On the welcome page the name sits on a label plate, like a title on the cover of a diary */
.app-title.boxed {
  font-size: 1.9rem;
  padding: 6px 20px 8px;
  color: var(--text);
  background: var(--white);
  border: 2px solid var(--stitch);
  border-radius: 8px;
  box-shadow: 0 0 0 3px var(--cover), 0 0 0 4px var(--stitch), inset 0 1px 3px rgb(0 0 0 / 0.12);
}

.topbar-controls {
  display: flex;
  align-items: center;
  gap: 16px;
}

/* Segmented control, used for the entry font and for the narrow page switch */
.seg {
  display: flex;
  border: 1px solid var(--field-border);
  border-radius: 8px;
  overflow: hidden;
}

.seg button {
  min-height: 2rem;
  padding: 0 12px;
  background: transparent;
  color: var(--text);
  border: none;
  font-family: var(--font);
  font-size: var(--fs-sm);
  font-weight: 600;
  cursor: pointer;
}

.seg button[aria-pressed='true'] {
  background: var(--tool-notebook);
  color: var(--on-accent);
}

.help-btn {
  width: 2rem; height: 2rem; padding: 0; cursor: pointer;
  background: transparent; color: var(--text);
  border: 1px solid var(--field-border); border-radius: 50%;
  font-family: var(--font); font-size: var(--fs-body); font-weight: 700;
}
.help-btn:hover { background: var(--gray-card); }
.help-btn:focus-visible { outline: 2px solid var(--tool-notebook); outline-offset: 2px; }

.switch-group {
  display: flex;
  align-items: center;
  gap: 8px;
}

.switch-label {
  min-width: 2.75rem;
  font-size: var(--fs-sm);
  color: var(--muted);
}

.switch {
  position: relative;
  display: inline-block;
  width: 44px;
  height: 26px;
}

.switch input { position: absolute; opacity: 0; inset: 0; width: 100%; height: 100%; cursor: pointer; }

.switch-slider {
  position: absolute;
  inset: 0;
  background: var(--field-border);
  border-radius: 26px;
  transition: background 0.2s;
  pointer-events: none;
}

.switch-slider::before {
  content: '';
  position: absolute;
  width: 20px;
  height: 20px;
  left: 3px;
  top: 3px;
  background: var(--on-accent);
  border-radius: 50%;
  transition: transform 0.2s;
}

.switch input:checked + .switch-slider { background: var(--stitch); }
.switch input:checked + .switch-slider::before { transform: translateX(18px); background: var(--cover-edge); }
.switch input:focus-visible + .switch-slider { outline: 2px solid var(--stitch); outline-offset: 2px; }

/* The title and the switches sit on the leather cover, above the pages. Everything on the cover
   uses the light --on-cover and --stitch colours, so it reads on the dark brown. */
.cover-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 16px;
  min-height: var(--bar-h);
  padding: 0 6px 8px 8px;
  color: var(--on-cover);
}

.cover-bar .seg { border-color: var(--stitch); }
.cover-bar .seg button { color: var(--on-cover); }
.cover-bar .seg button[aria-pressed='true'] { background: var(--stitch); color: var(--cover-edge); }
.cover-bar .help-btn { color: var(--on-cover); border-color: var(--stitch); }
.cover-bar .help-btn:hover { background: rgb(255 243 220 / 0.14); }
.cover-bar .switch-label { color: var(--on-cover); }
.cover-bar .switch-slider { background: var(--cover-edge); box-shadow: inset 0 0 0 1.5px var(--stitch); }
.cover-bar .switch-slider::before { background: var(--on-cover); }
.cover-bar .switch input:checked + .switch-slider { background: var(--stitch); }
.layout .cover-bar :focus-visible { outline: 2px solid var(--on-cover); outline-offset: 2px; }

.load-error {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin: 10px 28px 0;
  padding: 10px 14px;
  background: color-mix(in srgb, var(--danger) 10%, var(--white));
  color: var(--text);
  border: 1px solid var(--danger);
  border-radius: 8px;
}

.load-error p { color: var(--text); font-size: var(--fs-sm); }
.load-error code { font-family: ui-monospace, Consolas, monospace; }

.load-error button {
  flex-shrink: 0;
  height: var(--control-h);
  padding: 0 16px;
  background: var(--danger-fill);
  color: var(--on-danger);
  border: none;
  border-radius: 8px;
  font-family: var(--font);
  font-size: var(--fs-sm);
  font-weight: 600;
  cursor: pointer;
}

/* The book may grow larger than the window; the stage scrolls then */
.stage {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 14px 112px 28px 20px;
}

@media (prefers-reduced-motion: reduce) {
  .layout * { transition: none !important; }
}
</style>
