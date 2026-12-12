<script setup>
import { computed } from 'vue'
import { useCalendarStore } from '../stores/calendarStore'
import { formatDayRelative, formatTimeRange } from '@/utils/dates'

const store = useCalendarStore()
const LIMIT = 40

// Everything from the selected day on, grouped by day
const days = computed(() => {
  const upcoming = store.events.filter(event => event.date >= store.selected)
  const shown = upcoming.slice(0, LIMIT)
  const groups = []
  for (const event of shown) {
    const last = groups[groups.length - 1]
    if (last && last.date === event.date) last.events.push(event)
    else groups.push({ date: event.date, events: [event] })
  }
  return { groups, more: upcoming.length - shown.length }
})
</script>

<template>
  <div class="list-view">
    <section v-for="group in days.groups" :key="group.date" class="group" :aria-label="formatDayRelative(group.date)">
      <button class="group-head" @click="store.select(group.date)">{{ formatDayRelative(group.date) }}</button>
      <ul class="events">
        <li v-for="event in group.events" :key="event.id" class="item">
          <span class="when">{{ formatTimeRange(event.time, event.end_time) }}</span>
          <span class="what">{{ event.title }}</span>
        </li>
      </ul>
    </section>
    <p v-if="!days.groups.length" class="none">Nothing planned from this day on.</p>
    <p v-if="days.more > 0" class="none">and {{ days.more }} more</p>
  </div>
</template>

<style scoped>
.list-view { display: flex; flex-direction: column; gap: 10px; }
.group { display: flex; flex-direction: column; gap: 2px; }

.group-head {
  align-self: flex-start;
  min-height: 1.75rem;
  padding: 2px 8px;
  background: transparent;
  color: var(--muted);
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  font-family: var(--font);
  font-size: var(--fs-cap);
  font-weight: bold;
  text-transform: uppercase;
  letter-spacing: 1px;
  cursor: pointer;
}

.group-head:hover { background: var(--gray-card); }
.group-head:focus-visible { outline: 2px solid var(--blue); outline-offset: 2px; }

.events { list-style: none; margin: 0; padding: 0 0 0 8px; display: flex; flex-direction: column; gap: 2px; }
.item { display: flex; gap: 10px; align-items: baseline; font-size: var(--fs-sm); min-width: 0; }
.when { color: var(--blue); font-weight: bold; flex: none; }
.what { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.none { margin: 0; font-size: var(--fs-sm); color: var(--muted); }
</style>
