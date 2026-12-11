<script setup>
// Lets the user choose which tools their diary shows, and in which order.
// Tools are hidden, never deleted: their data stays in the database.
import { computed, nextTick, ref } from 'vue'
import { tools, starterSets } from '@/modules/registry'
import { useSettingsStore } from '@/stores/settingsStore'
import { useFocusTrap } from '@/composables/useFocusTrap'
import SaveStatus from './SaveStatus.vue'

defineProps({ accent: { type: String, default: 'notebook' } })
const emit = defineEmits(['close'])

const settings = useSettingsStore()
const panelRef = ref(null)

useFocusTrap({ isOpen: () => true, panelRef, onEscape: () => emit('close'), initialFocus: '.starter' })

const byId = Object.fromEntries(tools.map(tool => [tool.id, tool]))

// Tools that were new when the dialog opened keep their badge until it is closed
const fresh = new Set(settings.unseenIds)
settings.markSeen(settings.unseenIds)

const shown = computed(() => settings.enabledIds.map(id => byId[id]))
const hidden = computed(() => settings.order.filter(id => !settings.enabled.includes(id)).map(id => byId[id]))
const onlyOne = computed(() => settings.enabledIds.length === 1)

const setIsOn = (set) =>
  set.tools.length === settings.enabledIds.length && set.tools.every(id => settings.enabled.includes(id))

// A switched tool jumps to the other list, so the focus follows it to its new place
async function toggle(tool) {
  if (!settings.toggle(tool.id)) return
  await nextTick()
  panelRef.value?.querySelector(`[data-tool="${tool.id}"] input`)?.focus()
}

// Moving a tool keeps the focus on the button that was pressed, even when the row moves
const announcement = ref('')
function move(tool, direction) {
  if (settings.move(tool.id, direction)) {
    announcement.value = `${tool.label} moved to place ${settings.enabledIds.indexOf(tool.id) + 1} of ${settings.enabledIds.length}`
  }
}
</script>

<template>
  <div class="tools-backdrop" :style="{ '--accent': `var(--tool-${accent})` }" @mousedown.self="emit('close')">
    <div
      ref="panelRef"
      class="tools-panel"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tools-title"
      aria-describedby="tools-intro"
    >
      <h3 id="tools-title" class="tools-title">Your tools</h3>
      <p id="tools-intro" class="tools-intro">
        Choose what your diary shows. Hidden tools keep everything you wrote.
      </p>

      <div class="starters" role="group" aria-label="Starter sets">
        <button
          v-for="set in starterSets"
          :key="set.id"
          type="button"
          class="starter"
          :class="{ on: setIsOn(set) }"
          :aria-pressed="setIsOn(set)"
          @click="settings.setEnabled(set.tools)"
        >
          <span class="starter-name">{{ set.label }}</span>
          <span class="starter-note">{{ set.note }}</span>
        </button>
      </div>

      <h4 class="tools-group">In your book</h4>
      <ul class="tool-list" aria-label="Tools in your book">
        <li v-for="(tool, i) in shown" :key="tool.id" class="tool-row" :data-tool="tool.id">
          <span class="tool-icon" :style="{ background: `var(--tool-${tool.id})` }" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
                 stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path :d="tool.icon" /></svg>
          </span>
          <span class="tool-text">
            <span class="tool-name">
              {{ tool.label }}
              <span v-if="fresh.has(tool.id)" class="badge-new">New</span>
            </span>
            <span class="tool-desc">{{ tool.description }}</span>
          </span>
          <kbd class="tool-key" aria-hidden="true">Alt+{{ tool.shortcut }}</kbd>
          <span class="mover">
            <button type="button" class="icon-btn" :aria-label="`Move ${tool.label} up`"
                    :disabled="i === 0" @click="move(tool, 'up')">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4"
                   stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6" /></svg>
            </button>
            <button type="button" class="icon-btn" :aria-label="`Move ${tool.label} down`"
                    :disabled="i === shown.length - 1" @click="move(tool, 'down')">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4"
                   stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
            </button>
          </span>
          <label class="toggle">
            <input
              type="checkbox"
              role="switch"
              checked
              :disabled="onlyOne"
              :aria-label="`Show ${tool.label}`"
              :aria-describedby="onlyOne ? 'tools-last' : null"
              @change="toggle(tool)"
            />
            <span class="toggle-slider" aria-hidden="true"></span>
          </label>
        </li>
      </ul>
      <p v-if="onlyOne" id="tools-last" class="tools-hint">At least one tool has to stay in your book.</p>

      <template v-if="hidden.length">
        <h4 class="tools-group">Not in your book</h4>
        <ul class="tool-list" aria-label="Tools not in your book">
          <li v-for="tool in hidden" :key="tool.id" class="tool-row off" :data-tool="tool.id">
            <span class="tool-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
                   stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path :d="tool.icon" /></svg>
            </span>
            <span class="tool-text">
              <span class="tool-name">
                {{ tool.label }}
                <span v-if="fresh.has(tool.id)" class="badge-new">New</span>
              </span>
              <span class="tool-desc">{{ tool.description }}</span>
            </span>
            <label class="toggle">
              <input type="checkbox" role="switch" :aria-label="`Show ${tool.label}`" @change="toggle(tool)" />
              <span class="toggle-slider" aria-hidden="true"></span>
            </label>
          </li>
        </ul>
      </template>

      <div class="tools-foot">
        <span class="tools-saved">Saved in your diary database <SaveStatus /></span>
        <button type="button" class="btn-done" @click="emit('close')">Done</button>
      </div>

      <p class="sr-only" role="status" aria-live="polite">{{ announcement }}</p>
    </div>
  </div>
</template>

<style scoped>
.tools-backdrop {
  position: fixed;
  inset: 0;
  z-index: 100;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgb(28 17 9 / 0.55);
}

.tools-panel {
  width: min(560px, 100%);
  max-height: 100%;
  overflow-y: auto;
  padding: 22px 24px 18px;
  background: var(--raised);
  color: var(--text);
  border: 1px solid var(--raised-border);
  border-radius: 12px;
  box-shadow: 0 18px 40px rgb(0 0 0 / 0.35);
  font-family: var(--font);
}

.tools-title { font-family: var(--font-hand); font-size: 30px; font-weight: 600; line-height: 1.1; margin-bottom: 6px; }
.tools-intro { font-size: var(--fs-body); color: var(--muted); margin-bottom: 14px; }
.tools-group { font-size: var(--fs-sm); font-weight: 700; color: var(--muted); margin: 16px 0 6px; }

.starters { display: grid; grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); gap: 8px; }
.starter {
  display: flex; flex-direction: column; align-items: flex-start; gap: 2px;
  padding: 8px 10px; text-align: left; cursor: pointer;
  background: transparent; color: var(--text);
  border: 1px solid var(--field-border); border-radius: 8px; font-family: var(--font);
}
.starter:hover { background: var(--gray-card); }
.starter.on { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); }
.starter-name { font-size: var(--fs-sm); font-weight: 700; }
.starter-note { font-size: var(--fs-cap); color: var(--muted); }

.tool-list { list-style: none; margin: 0; padding: 0; }
.tool-row {
  display: flex; align-items: center; gap: 10px;
  padding: 8px 0; border-bottom: 1px solid var(--gray-border);
}
.tool-icon {
  flex-shrink: 0; width: 32px; height: 32px; display: grid; place-items: center;
  border-radius: 8px; color: var(--on-accent); background: var(--muted);
}
.tool-text { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.tool-name { font-size: var(--fs-body); font-weight: 700; }
.tool-desc { font-size: var(--fs-cap); color: var(--muted); }
.tool-key {
  font-family: var(--font); font-size: var(--fs-cap); color: var(--muted);
  border: 1px solid var(--gray-border); border-radius: 4px; padding: 1px 6px;
}
.badge-new {
  margin-left: 6px; padding: 1px 7px; border-radius: 999px;
  font-size: var(--fs-cap); font-weight: 700;
  background: var(--accent); color: var(--on-accent);
}
.mover { display: flex; gap: 2px; }
.icon-btn {
  width: 32px; height: 32px; display: grid; place-items: center; cursor: pointer;
  background: transparent; color: var(--text); border: 1px solid transparent; border-radius: 6px;
}
.icon-btn:hover:not(:disabled) { background: var(--gray-card); border-color: var(--gray-border); }
.icon-btn:disabled { opacity: 0.35; cursor: default; }

.toggle { position: relative; display: inline-flex; cursor: pointer; }
.toggle input { position: absolute; inset: 0; z-index: 1; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: inherit; }
.toggle-slider {
  width: 40px; height: 22px; border-radius: 999px; position: relative;
  background: var(--gray-border); border: 1px solid var(--field-border); transition: background 0.15s;
}
.toggle-slider::before {
  content: ''; position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; border-radius: 50%;
  background: var(--text); transition: transform 0.15s;
}
.toggle input:checked + .toggle-slider { background: var(--accent); }
.toggle input:checked + .toggle-slider::before { transform: translateX(18px); background: var(--on-accent); }
.toggle input:disabled { cursor: not-allowed; }
.toggle input:disabled + .toggle-slider { opacity: 0.6; }

.tools-hint { font-size: var(--fs-cap); color: var(--muted); margin-top: 6px; }

.tools-foot { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 18px; }
.tools-saved { font-size: var(--fs-cap); color: var(--muted); display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.btn-done {
  height: var(--control-h); padding: 0 22px; cursor: pointer;
  background: var(--accent); color: var(--on-accent);
  border: 1px solid transparent; border-radius: 8px;
  font-family: var(--font); font-size: var(--fs-sm); font-weight: 600;
}
.btn-done:hover { filter: brightness(1.08); }

.starter:focus-visible, .icon-btn:focus-visible, .btn-done:focus-visible,
.toggle:has(input:focus-visible) .toggle-slider {
  outline: 2px solid var(--accent); outline-offset: 2px;
}

.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

/* Narrow screens: the dialog slides up from the bottom edge as a sheet */
.layout.narrow .tools-backdrop { align-items: flex-end; padding: 0; }
.layout.narrow .tools-panel { width: 100%; max-height: 90%; border-radius: 16px 16px 0 0; }
.layout.narrow .tool-key { display: none; }

@media (prefers-reduced-motion: no-preference) {
  .layout.narrow .tools-panel { animation: sheet 0.18s ease-out; }
}
@keyframes sheet { from { transform: translateY(24px); opacity: 0; } to { transform: none; opacity: 1; } }
</style>
