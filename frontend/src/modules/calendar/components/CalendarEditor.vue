<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useCalendarStore } from '../stores/calendarStore'
import CalendarWeek from './CalendarWeek.vue'
import CalendarList from './CalendarList.vue'
import {
  addDays, daysInMonth, formatDay, monthGrid, monthName, parseIso, todayIso, toIso, weekdayShort, weekdayIndex
} from '@/utils/dates'
import { plural } from '@/utils/plural'

const store = useCalendarStore()
const gridRef = ref(null)

const title = ref('')
const time = ref('')
const endTime = ref('')
const views = [['month', 'Month'], ['week', 'Week'], ['agenda', 'Agenda']]
const endProblem = computed(() => endTime.value && (!time.value ? 'Set a start time first' : endTime.value <= time.value ? 'The end must be after the start' : ''))
const note = ref('')
const titleInput = ref(null)

const weeks = computed(() => monthGrid(store.visible))
const today = computed(() => todayIso())
const heading = computed(() => `${monthName(store.visible.month)} ${store.visible.year}`)

// The day that has keyboard focus. Arrow keys move it, Enter selects it.
const focused = ref(store.selected)
watch(() => store.selected, (iso) => { focused.value = iso })

const count = (iso) => store.byDay.get(iso)?.length ?? 0

// "Friday, December 11, 2 events", the label a screen reader reads for a day
function label(iso) {
  const n = count(iso)
  return n ? `${formatDay(iso)}, ${plural(n, 'event', 'events')}` : formatDay(iso)
}

async function move(iso) {
  const { year, month } = parseIso(iso)
  if (year !== store.visible.year || month !== store.visible.month) store.select(iso)
  focused.value = iso
  await nextTick()
  gridRef.value?.querySelector(`[data-day="${iso}"]`)?.focus()
}

function onKeydown(e) {
  const here = focused.value
  const { year, month, day } = parseIso(here)
  const steps = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }
  let target
  if (e.key in steps) target = addDays(here, steps[e.key])
  else if (e.key === 'Home') target = addDays(here, -weekdayIndex(here))
  else if (e.key === 'End') target = addDays(here, 6 - weekdayIndex(here))
  else if (e.key === 'PageUp' || e.key === 'PageDown') {
    const index = year * 12 + (month - 1) + (e.key === 'PageUp' ? -1 : 1)
    const next = { year: Math.floor(index / 12), month: index % 12 + 1 }
    target = toIso(next.year, next.month, Math.min(day, daysInMonth(next.year, next.month)))
  } else return
  e.preventDefault()
  move(target)
}

// A double click on Add must not save the same event twice while the first is being saved
let adding = false
async function add() {
  if (adding) return
  if (!title.value.trim()) { titleInput.value?.focus(); return }
  if (endProblem.value) return
  adding = true
  try {
    await store.createEvent({ title: title.value, date: store.selected, time: time.value, end_time: endTime.value, note: note.value })
  } finally {
    adding = false
  }
  title.value = ''
  time.value = ''
  endTime.value = ''
  note.value = ''
  titleInput.value?.focus()
}
</script>

<template>
  <div class="calendar">

    <div class="month-bar">
      <div class="views" role="group" aria-label="View">
        <button v-for="[id, name] in views" :key="id" class="view-btn" :aria-pressed="store.view === id" @click="store.setView(id)">{{ name }}</button>
      </div>
      <span class="bar-gap"></span>
      <button v-if="store.view !== 'agenda'" class="nav-btn" :aria-label="store.view === 'week' ? 'Previous week' : 'Previous month'" @click="store.page(-1)">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"
             stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
      </button>
      <button class="nav-btn today-btn" :disabled="store.selected === today"
              @click="store.goToToday()">Today</button>
      <button v-if="store.view !== 'agenda'" class="nav-btn" :aria-label="store.view === 'week' ? 'Next week' : 'Next month'" @click="store.page(1)">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"
             stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
      </button>
    </div>

    <CalendarWeek v-if="store.view === 'week'" />
    <CalendarList v-else-if="store.view === 'agenda'" />

    <div v-else ref="gridRef" class="grid" role="grid" :aria-label="heading" @keydown="onKeydown">
      <div class="row head" role="row">
        <span v-for="(name, i) in weekdayShort" :key="name" class="weekday" role="columnheader"
              :aria-label="['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'][i]">{{ name }}</span>
      </div>
      <div v-for="week in weeks" :key="week[0].iso" class="row" role="row">
        <div v-for="d in week" :key="d.iso" class="cell" role="gridcell" :aria-selected="d.iso === store.selected">
          <button
            class="day"
            :class="{
              selected: d.iso === store.selected,
              today: d.iso === today,
              outside: !d.inMonth
            }"
            :data-day="d.iso"
            :tabindex="d.iso === focused ? 0 : -1"
            :aria-label="label(d.iso)"
            :aria-current="d.iso === today ? 'date' : undefined"
            @click="focused = d.iso; store.select(d.iso)"
          >
            <span class="num" aria-hidden="true">{{ d.day }}</span>
            <span v-if="count(d.iso)" class="dot" aria-hidden="true"></span>
          </button>
        </div>
      </div>
    </div>

    <form class="add" @submit.prevent="add">
      <div class="section-label">New event on {{ formatDay(store.selected) }}</div>
      <div class="add-row">
        <input ref="titleInput" v-model="title" class="cal-title" aria-label="Event title" placeholder="New event…"
               maxlength="200" />
        <input v-model="time" class="cal-time" type="time" aria-label="Start time, optional" />
        <input v-model="endTime" class="cal-time cal-end" type="time" aria-label="End time, optional" :aria-invalid="!!endProblem" aria-describedby="end-problem" />
      </div>
      <p id="end-problem" class="problem" :hidden="!endProblem" role="status">{{ endProblem }}</p>
      <div class="add-row">
        <input v-model="note" class="cal-note" aria-label="Note, optional" placeholder="Note (optional)"
               maxlength="5000" />
        <button class="add-btn" type="submit">Add</button>
      </div>
    </form>

  </div>
</template>

<style scoped>
.calendar {
  display: flex;
  flex-direction: column;
  gap: 14px;
  overflow-y: auto;
}

.month-bar {
  display: flex;
  align-items: center;
  gap: 6px;
}

.bar-gap { flex: 1; }

.views { display: inline-flex; border: 1px solid var(--field-border); border-radius: var(--radius-btn); overflow: hidden; }

.view-btn {
  min-height: 2.25rem;
  padding: 0 12px;
  background: var(--white);
  color: var(--text);
  border: none;
  font-family: var(--font);
  font-size: var(--fs-sm);
  cursor: pointer;
}

.view-btn + .view-btn { border-left: 1px solid var(--field-border); }
.view-btn[aria-pressed="true"] { background: var(--blue); color: var(--on-accent); }
.view-btn:focus-visible { outline: 2px solid var(--blue); outline-offset: -2px; }

.problem { margin: 0; font-size: var(--fs-sm); color: var(--danger); }

.nav-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 2.25rem;
  height: 2.25rem;
  padding: 0 10px;
  background: var(--white);
  color: var(--text);
  border: 1px solid var(--field-border);
  border-radius: var(--radius-btn);
  font-family: var(--font);
  font-size: var(--fs-sm);
  cursor: pointer;
}

.nav-btn:hover:not(:disabled) { background: var(--gray-card); }
.nav-btn:disabled { color: var(--muted); cursor: default; }

.grid {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: none;
}

.row {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 2px;
}

.weekday {
  text-align: center;
  font-size: var(--fs-cap);
  font-weight: bold;
  color: var(--muted);
  text-transform: uppercase;
  letter-spacing: 1px;
  padding: 2px 0 4px;
}

.cell { display: flex; }

.day {
  position: relative;
  flex: 1;
  min-height: 2.5rem;
  display: flex;
  align-items: center;
  justify-content: center;
  background: transparent;
  color: var(--text);
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  font-family: var(--font);
  font-size: var(--fs-body);
  cursor: pointer;
}

.day:hover { background: var(--gray-card); }
.day.outside { color: var(--muted); }
.day.today { border-color: var(--blue); font-weight: bold; }
.day.selected { background: var(--blue); color: var(--on-accent); }
.day.selected:hover { background: var(--blue-dark); }
.day:focus-visible { outline: 2px solid var(--blue); outline-offset: 2px; }

.dot {
  position: absolute;
  bottom: 5px;
  left: 50%;
  width: 5px;
  height: 5px;
  margin-left: -2.5px;
  border-radius: 50%;
  background: var(--blue);
}

.day.selected .dot { background: var(--on-accent); }

.section-label {
  font-size: var(--fs-cap);
  font-weight: bold;
  color: var(--muted);
  text-transform: uppercase;
  letter-spacing: 1px;
}

.add {
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex: none;
}

.add-row { display: flex; gap: 8px; }

.add input {
  min-width: 0;
  padding: 8px 12px;
  background: var(--white);
  color: var(--text);
  border: 1px solid var(--field-border);
  border-radius: var(--radius-btn);
  font-family: var(--font);
  font-size: var(--fs-body);
}

.add input::placeholder { color: var(--muted); }
.cal-title, .cal-note { flex: 1; }
.cal-time { width: 6.75rem; }

.add-btn {
  padding: 8px 18px;
  background: var(--blue);
  color: var(--on-accent);
  border: none;
  border-radius: var(--radius-btn);
  font-family: var(--font);
  font-size: var(--fs-body);
  font-weight: bold;
  cursor: pointer;
}

.add-btn:hover { background: var(--blue-dark); }
</style>
