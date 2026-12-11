<script setup>
// Searches the tools that are shown. A result opens in its own tool.
import { computed, ref } from 'vue'
import { tools } from '@/modules/registry'
import { useSettingsStore } from '@/stores/settingsStore'
import { useFocusTrap } from '@/composables/useFocusTrap'

const props = defineProps({ accent: { type: String, default: 'notebook' } })
const emit = defineEmits(['close', 'open'])

const settings = useSettingsStore()
const panelRef = ref(null)
useFocusTrap({ isOpen: () => true, panelRef, onEscape: () => emit('close'), initialFocus: '.sd-input' })

const stores = Object.fromEntries(tools.map(tool => [tool.id, tool.useStore()]))
const shown = computed(() => settings.enabledIds.map(id => tools.find(tool => tool.id === id)).filter(tool => tool?.search))

const query = ref('')
const PER_TOOL = 6

const groups = computed(() => {
  const q = query.value.trim()
  if (!q) return []
  return shown.value
    .map(tool => {
      const all = tool.search(stores[tool.id], q)
      return { tool, results: all.slice(0, PER_TOOL), more: all.length - PER_TOOL }
    })
    .filter(group => group.results.length)
})
const total = computed(() => groups.value.reduce((sum, g) => sum + g.results.length + Math.max(0, g.more), 0))
const summary = computed(() => {
  if (!query.value.trim()) return ''
  return total.value ? `${total.value} ${total.value === 1 ? 'result' : 'results'}` : 'No results'
})

function open(tool, result) {
  tool.reveal?.(stores[tool.id], result.id)
  emit('open', tool.id)
}
</script>

<template>
  <div class="sd-backdrop" :style="{ '--accent': `var(--tool-${accent})` }" @mousedown.self="emit('close')">
    <div ref="panelRef" class="sd-panel" role="dialog" aria-modal="true" aria-labelledby="sd-heading">
      <h3 id="sd-heading" class="sd-heading">Search</h3>
      <label class="sd-label">
        <span>Search all tools</span>
        <input v-model="query" class="sd-input" type="search" autocomplete="off" placeholder="A word from a note, todo or event" />
      </label>
      <p class="sd-summary" role="status">{{ summary }}</p>

      <section v-for="group in groups" :key="group.tool.id" class="sd-group" :aria-label="group.tool.label">
        <h4 class="sd-tool">{{ group.tool.label }}</h4>
        <ul class="sd-list">
          <li v-for="result in group.results" :key="result.id">
            <button class="sd-result" @click="open(group.tool, result)">
              <span class="sd-title">{{ result.title }}</span>
              <span v-if="result.detail" class="sd-detail">{{ result.detail }}</span>
            </button>
          </li>
        </ul>
        <p v-if="group.more > 0" class="sd-more">and {{ group.more }} more in {{ group.tool.label }}</p>
      </section>

      <div class="sd-foot"><button class="sd-close" @click="emit('close')">Close</button></div>
    </div>
  </div>
</template>

<style scoped>
.sd-backdrop {
  position: fixed; inset: 0; z-index: 100;
  display: flex; align-items: flex-start; justify-content: center;
  padding: 8vh 24px 24px; background: rgb(28 17 9 / 0.55);
}
.sd-panel {
  width: min(560px, 100%); max-height: 100%; overflow-y: auto;
  padding: 22px 24px 18px; background: var(--raised); color: var(--text);
  border: 1px solid var(--raised-border); border-radius: 12px;
  box-shadow: 0 18px 40px rgb(0 0 0 / 0.35); font-family: var(--font);
}
.sd-heading { font-family: var(--font-hand); font-size: 30px; font-weight: 600; line-height: 1.1; margin-bottom: 10px; }
.sd-label { display: flex; flex-direction: column; gap: 3px; font-size: var(--fs-sm); color: var(--muted); }
.sd-input {
  padding: 8px 10px; background: var(--white); color: var(--text);
  border: 1px solid var(--field-border); border-radius: var(--radius-btn);
  font-family: var(--font); font-size: var(--fs-body);
}
.sd-input:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
.sd-summary { min-height: 1.4em; margin: 6px 0 4px; font-size: var(--fs-sm); color: var(--muted); }
.sd-group { margin-top: 8px; }
.sd-tool { font-size: var(--fs-cap); font-weight: bold; text-transform: uppercase; letter-spacing: 1px; color: var(--muted); margin-bottom: 4px; }
.sd-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
.sd-result {
  width: 100%; display: flex; flex-direction: column; align-items: flex-start; gap: 1px; text-align: left;
  padding: 6px 10px; background: var(--white); color: var(--text);
  border: 1px solid var(--gray-border); border-radius: var(--radius-sm); cursor: pointer; font-family: var(--font);
}
.sd-result:hover { background: var(--gray-card); }
.sd-result:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
.sd-title { font-size: var(--fs-body); font-weight: bold; }
.sd-detail { font-size: var(--fs-sm); color: var(--muted); max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sd-more { margin: 4px 0 0; font-size: var(--fs-sm); color: var(--muted); }
.sd-foot { display: flex; justify-content: flex-end; margin-top: 14px; }
.sd-close {
  height: var(--control-h); padding: 0 22px; cursor: pointer; border-radius: 8px;
  background: transparent; color: var(--text); border: 1px solid var(--field-border);
  font-family: var(--font); font-size: var(--fs-sm); font-weight: 600;
}
.sd-close:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

.layout.narrow .sd-backdrop { align-items: flex-end; padding: 0; }
.layout.narrow .sd-panel { width: 100%; max-height: 90%; border-radius: 16px 16px 0 0; }
</style>
