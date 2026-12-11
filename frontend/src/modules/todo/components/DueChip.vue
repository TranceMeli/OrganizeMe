<script setup>
import { computed } from 'vue'
import { dueStatus, formatMonthDay } from '@/utils/dates'

const props = defineProps({ due: String })

const status = computed(() => dueStatus(props.due))
// Never colour alone: the state is also in the words and in the icon
const text = computed(() => {
  if (status.value === 'overdue') return `Overdue, ${formatMonthDay(props.due)}`
  if (status.value === 'today') return 'Today'
  return formatMonthDay(props.due)
})
const icon = computed(() => ({
  overdue: 'M12 9v4M12 17h.01M10.3 4.3L2.6 18a2 2 0 0 0 1.7 3h15.4a2 2 0 0 0 1.7-3L13.7 4.3a2 2 0 0 0-3.4 0z',
  today: 'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
  later: 'M5 6h14a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM4 10h16M8 4v4M16 4v4'
}[status.value]))
</script>

<template>
  <span v-if="status" class="due-chip" :class="status" :data-status="status">
    <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"
         stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="icon" /></svg>
    {{ text }}
  </span>
</template>

<style scoped>
.due-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: none;
  padding: 1px 8px;
  border-radius: 99px;
  font-size: var(--fs-cap);
  white-space: nowrap;
  background: var(--gray-card);
  color: var(--muted);
  border: 1px solid var(--gray-border);
}

.overdue { background: transparent; color: var(--danger); border-color: var(--danger); font-weight: bold; }
.today { color: var(--blue); border-color: var(--blue); font-weight: bold; }
</style>
