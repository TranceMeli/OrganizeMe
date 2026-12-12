<script setup>
import { computed } from 'vue'
import { useCalendarStore } from '../stores/calendarStore'
import { formatDay, formatDayRelative, formatDuration, formatShortDayRelative, formatTimeRange } from '@/utils/dates'

const store = useCalendarStore()

const LIMIT = 8
// A change the store refuses, such as an end before the start, puts the old value back in the field
async function change(e, id, changes, previous) {
  const field = e.target
  if ((await store.updateEvent(id, changes)) === false) field.value = previous ?? ''
}

const upcoming = computed(() => store.afterSelectedDay.slice(0, LIMIT))
const more = computed(() => store.afterSelectedDay.length - upcoming.value.length)
</script>

<template>
  <div class="agenda">

    <section class="section" aria-labelledby="agenda-day">
      <h3 id="agenda-day" class="section-label">{{ formatDay(store.selected) }}</h3>

      <ul v-if="store.onSelectedDay.length" class="events">
        <li v-for="event in store.onSelectedDay" :key="event.id" class="event">
          <div class="event-line">
            <input
              class="event-time"
              type="time"
              :aria-label="`Start time of ${event.title}, optional`"
              :value="event.time ?? ''"
              @change="change($event, event.id, { time: $event.target.value }, event.time)"
            />
            <input
              class="event-title"
              :aria-label="`Title of ${event.title}`"
              :value="event.title"
              maxlength="200"
              @change="store.updateEvent(event.id, { title: $event.target.value }); $event.target.value = event.title"
            />
            <button class="del-btn" :aria-label="`Delete ${event.title}`" title="Delete" @click="store.deleteEvent(event.id)">
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor"
                   stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-12M9 7V4h6v3" />
              </svg>
            </button>
          </div>
          <div class="end-line">
            <label class="end-label">
              <span class="end-text">Ends</span>
              <input
                class="event-end"
                type="time"
                :aria-label="`End time of ${event.title}, optional`"
                :disabled="!event.time"
                :value="event.end_time ?? ''"
                @change="change($event, event.id, { end_time: $event.target.value }, event.end_time)"
              />
            </label>
            <span v-if="event.end_time" class="event-dur">{{ formatDuration(event.time, event.end_time) }}</span>
            <span v-if="!event.time" class="event-dur">Set a start time first</span>
          </div>
          <input
            class="event-note"
            :aria-label="`Note for ${event.title}`"
            placeholder="Add a note"
            :value="event.note"
            maxlength="5000"
            @change="store.updateEvent(event.id, { note: $event.target.value })"
          />
        </li>
      </ul>
      <p v-else class="empty">Nothing planned for this day.</p>
    </section>

    <section class="section" aria-labelledby="agenda-upcoming">
      <h3 id="agenda-upcoming" class="section-label">After this day</h3>

      <ul v-if="upcoming.length" class="events">
        <li v-for="event in upcoming" :key="event.id">
          <button class="upcoming" :aria-label="`${formatDayRelative(event.date)}${event.time ? ', ' + formatTimeRange(event.time, event.end_time) : ''}: ${event.title}`"
                  @click="store.select(event.date)">
            <span class="up-date">{{ formatShortDayRelative(event.date) }}</span>
            <span class="up-time">{{ event.time ? (event.end_time ? `${event.time}–${event.end_time}` : event.time) : 'All day' }}</span>
            <span class="up-title">{{ event.title }}</span>
          </button>
        </li>
      </ul>
      <p v-else class="empty">Nothing after this day.</p>
      <p v-if="more > 0" class="empty">and {{ more }} more</p>
    </section>

  </div>
</template>

<style scoped>
.agenda {
  display: flex;
  flex-direction: column;
  gap: 20px;
  overflow-y: auto;
}

.section { display: flex; flex-direction: column; gap: 6px; }

.section-label {
  font-size: var(--fs-cap);
  font-weight: bold;
  color: var(--muted);
  text-transform: uppercase;
  letter-spacing: 1px;
}

.events {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.event {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px 10px;
  background: var(--white);
  border: 1px solid var(--gray-border);
  border-radius: var(--radius-sm);
}

.event-line { display: flex; align-items: center; gap: 8px; }

.event input {
  min-width: 0;
  background: transparent;
  color: var(--text);
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  font-family: var(--font);
  font-size: var(--fs-body);
  padding: 2px 4px;
  min-height: 1.75rem;
}

.event input:hover, .event input:focus { border-color: var(--field-border); }
.event-time { width: 6.5rem; flex: none; color: var(--blue); font-weight: bold; }
.event-title { flex: 1; font-weight: bold; }
.end-line { display: flex; align-items: center; gap: 8px; }
.end-label { display: inline-flex; align-items: center; gap: 6px; font-size: var(--fs-sm); color: var(--muted); }
.event-end { width: 6.5rem; flex: none; }
.event-dur { font-size: var(--fs-sm); color: var(--muted); }
.event-note { font-size: var(--fs-sm); color: var(--muted); }
.event-note::placeholder { color: var(--muted); }

.del-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 2rem;
  height: 2rem;
  background: transparent;
  border: none;
  cursor: pointer;
  color: var(--muted);
  border-radius: 6px;
  opacity: 0;
}

.del-btn:hover { color: var(--text); background: var(--gray-card); }
.del-btn:focus-visible { opacity: 1; outline: 2px solid var(--blue); }
.event:hover .del-btn, .event:focus-within .del-btn { opacity: 1; }

.upcoming {
  width: 100%;
  display: grid;
  grid-template-columns: 6.5rem 6rem 1fr;
  gap: 8px;
  align-items: baseline;
  text-align: left;
  padding: 6px 10px;
  background: var(--white);
  color: var(--text);
  border: 1px solid var(--gray-border);
  border-radius: var(--radius-sm);
  font-family: var(--font);
  font-size: var(--fs-body);
  cursor: pointer;
}

.upcoming:hover { background: var(--gray-card); }
.up-date { color: var(--blue); font-weight: bold; }
.up-time { color: var(--muted); font-size: var(--fs-sm); }
.up-title { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.empty { font-size: var(--fs-sm); color: var(--muted); padding: 2px 0; }
</style>
