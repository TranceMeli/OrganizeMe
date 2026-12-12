<script setup>
// Lists the keyboard shortcuts. The tools come from the settings, so a hidden tool has no line.
import { computed, ref } from 'vue'
import { tools } from '@/modules/registry'
import { useSettingsStore } from '@/stores/settingsStore'
import { useFocusTrap } from '@/composables/useFocusTrap'

defineProps({ accent: { type: String, default: 'notebook' } })
const emit = defineEmits(['close'])

const settings = useSettingsStore()
const panelRef = ref(null)
useFocusTrap({ isOpen: () => true, panelRef, onEscape: () => emit('close'), initialFocus: '.kd-close' })

const shown = computed(() => settings.enabledIds.map(id => tools.find(tool => tool.id === id)).filter(Boolean))
const canQuickAdd = computed(() => shown.value.some(tool => tool.quickAdd))

const rows = computed(() => [
  ...shown.value.map(tool => ({ keys: `Alt+${tool.shortcut}`, what: `Open ${tool.label}` })),
  { keys: 'Alt+N', what: 'New item in the current tool' },
  ...(canQuickAdd.value ? [{ keys: 'Alt+Q', what: 'Quick add a note, todo or event' }] : []),
  { keys: 'Alt+S', what: 'Search all tools' },
  { keys: '?', what: 'Show this list' },
  { keys: 'Esc', what: 'Close a dialog' }
])
</script>

<template>
  <div class="kd-backdrop" :style="{ '--accent': `var(--tool-${accent})` }" @mousedown.self="emit('close')">
    <div ref="panelRef" class="kd-panel" role="dialog" aria-modal="true" aria-labelledby="kd-heading">
      <h3 id="kd-heading" class="kd-heading">Keyboard shortcuts</h3>
      <table class="kd-table">
        <caption class="kd-caption">A shortcut stays with its tool, whatever the place of its tab.</caption>
        <thead><tr><th scope="col">Keys</th><th scope="col">Action</th></tr></thead>
        <tbody>
          <tr v-for="row in rows" :key="row.keys">
            <td><kbd class="kd-key">{{ row.keys }}</kbd></td>
            <td>{{ row.what }}</td>
          </tr>
        </tbody>
      </table>
      <div class="kd-foot"><button class="kd-close" @click="emit('close')">Close</button></div>
    </div>
  </div>
</template>

<style scoped>
.kd-backdrop {
  position: fixed; inset: 0; z-index: 100;
  display: flex; align-items: flex-start; justify-content: center;
  padding: 8vh 24px 24px; background: rgb(28 17 9 / 0.55);
}
.kd-panel {
  width: min(460px, 100%); max-height: 100%; overflow-y: auto;
  padding: 22px 24px 18px; background: var(--raised); color: var(--text);
  border: 1px solid var(--raised-border); border-radius: 12px;
  box-shadow: 0 18px 40px rgb(0 0 0 / 0.35); font-family: var(--font);
}
.kd-heading { font-family: var(--font-hand); font-size: 30px; font-weight: 600; line-height: 1.1; margin-bottom: 10px; }
.kd-table { width: 100%; border-collapse: collapse; font-size: var(--fs-body); }
.kd-caption { text-align: left; font-size: var(--fs-sm); color: var(--muted); padding-bottom: 8px; }
.kd-table th { text-align: left; font-size: var(--fs-cap); text-transform: uppercase; letter-spacing: 1px; color: var(--muted); padding: 4px 0; }
.kd-table td { padding: 5px 12px 5px 0; border-top: 1px solid var(--gray-border); }
.kd-key {
  display: inline-block; padding: 1px 8px; background: var(--white); color: var(--text);
  border: 1px solid var(--field-border); border-radius: 6px; font-family: var(--font); font-size: var(--fs-sm); font-weight: 600;
}
.kd-foot { display: flex; justify-content: flex-end; margin-top: 14px; }
.kd-close {
  height: var(--control-h); padding: 0 22px; cursor: pointer; border-radius: 8px;
  background: transparent; color: var(--text); border: 1px solid var(--field-border);
  font-family: var(--font); font-size: var(--fs-sm); font-weight: 600;
}
.kd-close:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

.layout.narrow .kd-backdrop { align-items: flex-end; padding: 0; }
.layout.narrow .kd-panel { width: 100%; max-height: 90%; border-radius: 16px 16px 0 0; }
</style>
