<script setup>
// Compact list of a tool's items on the right page. Emits the id of the clicked item.
// The list has a handle on its bottom right corner: drag it or use the arrow keys to give the list
// more or less room. The height is remembered for the tool (`name`).
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { getListHeight, setListHeight } from '@/composables/useLayoutPrefs'

const props = defineProps({
  items:    Array,
  activeId: String,
  name:     { type: String, default: 'list' }
})

const emit = defineEmits(['select'])

const MIN = 72
const STEP = 24
const wrap = ref(null)
const height = computed(() => getListHeight(props.name))
let start = null

// The handle reports the height that is on screen, also while it is automatic
const shown = ref(0)
const measure = () => { shown.value = current() }
onMounted(measure)
watch([height, () => props.items?.length], () => nextTick(measure))

function shortDate(dateStr) {
  if (!dateStr) return ''
  return new Date(dateStr).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

// The list may take three quarters of the page it sits on, so the item below it always keeps room
const maxHeight = () => Math.max(MIN, Math.round((wrap.value?.parentElement?.clientHeight ?? 400) * 0.75))
const clamp = (px) => Math.min(maxHeight(), Math.max(MIN, px))
const current = () => Math.round(wrap.value?.getBoundingClientRect().height ?? MIN)

function down(e) {
  start = { y: e.clientY, h: current() }
  e.currentTarget.setPointerCapture(e.pointerId)
}
function move(e) {
  if (start) setListHeight(props.name, clamp(start.h + e.clientY - start.y))
}
function up() { start = null }

function key(e) {
  const now = height.value ?? current()
  const next = { ArrowUp: now - STEP, ArrowDown: now + STEP, Home: MIN, End: maxHeight() }[e.key]
  if (e.key === 'Enter') { e.preventDefault(); return setListHeight(props.name, null) }
  if (next === undefined) return
  e.preventDefault()
  setListHeight(props.name, clamp(next))
}
</script>

<template>
  <div ref="wrap" class="list-wrap" :class="{ sized: height }" :style="height ? { height: height + 'px' } : null">
    <div class="item-list">
      <button
        v-for="item in items"
        :key="item.id"
        class="item"
        :class="{ active: item.id === activeId }"
        @click="emit('select', item.id)"
      >
        <span class="item-title">{{ item.title || 'Untitled' }}</span>
        <span class="item-date">{{ shortDate(item.created_at) }}</span>
      </button>
      <div v-if="!items.length" class="item-empty">Nothing here yet</div>
    </div>
    <div
      class="list-grip"
      role="separator"
      aria-orientation="horizontal"
      tabindex="0"
      aria-label="Resize the list"
      title="Drag to resize the list, double-click to reset"
      :aria-valuenow="shown"
      :aria-valuemin="MIN"
      :aria-valuemax="maxHeight()"
      @pointerdown="down"
      @pointermove="move"
      @pointerup="up"
      @pointercancel="up"
      @keydown="key"
      @dblclick="setListHeight(name, null)"
    >
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor"
           stroke-width="2" stroke-linecap="round" aria-hidden="true">
        <path d="M20 12l-8 8M20 4L4 20" />
      </svg>
    </div>
  </div>
</template>

<style scoped>
.list-wrap {
  position: relative;
  display: flex;
  flex-direction: column;
  flex: 0 1 auto;
  max-height: 36%;
  min-height: 0;
  padding-bottom: 16px;
  margin-bottom: 8px;
}

/* A height the user chose replaces the automatic one */
.list-wrap.sized { flex: 0 0 auto; max-height: 75%; }

.item-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 2px;
}

.list-grip {
  position: absolute;
  right: 0;
  bottom: 0;
  width: 18px;
  height: 16px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--muted);
  cursor: ns-resize;
  touch-action: none;
}
.list-grip:hover,
.list-grip:focus-visible { color: var(--blue); }

.item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-height: var(--control-h);
  padding: 4px 12px;
  border: 1px solid var(--gray-border);
  border-radius: 8px;
  background: var(--white);
  color: var(--text);
  font-family: var(--font);
  font-size: var(--fs-sm);
  text-align: left;
  cursor: pointer;
}

.item:hover { border-color: var(--blue); }
.item.active { border-color: var(--blue); box-shadow: 0 0 0 1px var(--blue); }

.item-title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.item-date {
  flex-shrink: 0;
  font-size: var(--fs-cap);
  color: var(--muted);
}

.item-empty {
  font-size: var(--fs-sm);
  color: var(--muted);
  padding: 4px 2px;
}
</style>
