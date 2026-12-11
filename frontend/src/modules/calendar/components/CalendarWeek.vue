<script setup>
import { useCalendarStore } from '../stores/calendarStore'
import { formatDay, formatTimeRange, parseIso, todayIso, weekdayIndex, weekdayName } from '@/utils/dates'

const store = useCalendarStore()
const eventsOn = (iso) => store.byDay.get(iso) ?? []
const heading = (iso) => `${weekdayName(weekdayIndex(iso))} ${parseIso(iso).day}`
</script>

<template>
  <div class="week">
    <section v-for="iso in store.weekDays" :key="iso" class="day-block" :aria-label="formatDay(iso)">
      <button
        class="day-head"
        :class="{ selected: iso === store.selected, today: iso === todayIso() }"
        :aria-current="iso === todayIso() ? 'date' : undefined"
        :aria-pressed="iso === store.selected"
        @click="store.select(iso)"
      >{{ heading(iso) }}<span v-if="iso === todayIso()" class="today-mark"> (today)</span></button>
      <ul v-if="eventsOn(iso).length" class="list">
        <li v-for="event in eventsOn(iso)" :key="event.id" class="item">
          <span class="when">{{ formatTimeRange(event.time, event.end_time) }}</span>
          <span class="what">{{ event.title }}</span>
        </li>
      </ul>
      <p v-else class="none">No events</p>
    </section>
  </div>
</template>

<style scoped>
.week { display: flex; flex-direction: column; gap: 6px; }

.day-block { display: grid; grid-template-columns: 6.5rem minmax(0, 1fr); gap: 4px 10px; align-items: start; }

.day-head {
  min-height: 1.75rem;
  text-align: left;
  padding: 2px 8px;
  background: transparent;
  color: var(--text);
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  font-family: var(--font);
  font-size: var(--fs-sm);
  cursor: pointer;
}

.day-head:hover { background: var(--gray-card); }
.day-head.today { border-color: var(--blue); font-weight: bold; }
.day-head.selected { background: var(--blue); color: var(--on-accent); }
.day-head:focus-visible { outline: 2px solid var(--blue); outline-offset: 2px; }
.today-mark { display: none; }

.list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
.item { display: flex; gap: 8px; align-items: baseline; font-size: var(--fs-sm); min-width: 0; }
.when { color: var(--blue); font-weight: bold; flex: none; }
.what { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.none { margin: 0; padding: 4px 0; font-size: var(--fs-sm); color: var(--muted); }

@media (max-width: 480px) { .day-block { grid-template-columns: 5.25rem minmax(0, 1fr); } }
</style>
