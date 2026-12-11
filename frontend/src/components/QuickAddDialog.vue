<script setup>
// Adds a note, a todo or an event without leaving the tool the user is in.
import { computed, nextTick, ref } from 'vue'
import { tools } from '@/modules/registry'
import { useSettingsStore } from '@/stores/settingsStore'
import { useFocusTrap } from '@/composables/useFocusTrap'

const props = defineProps({ accent: { type: String, default: 'notebook' } })
const emit = defineEmits(['close'])

const settings = useSettingsStore()
const panelRef = ref(null)
const titleRef = ref(null)

useFocusTrap({ isOpen: () => true, panelRef, onEscape: () => emit('close'), initialFocus: '.qa-title' })

// Only tools that are shown and know how to take a quick item
const kinds = computed(() => settings.enabledIds
  .map(id => tools.find(tool => tool.id === id))
  .filter(tool => tool?.quickAdd))
const stores = Object.fromEntries(tools.map(tool => [tool.id, tool.useStore()]))

// The tool the user is in comes first, if it can take a quick item
const kindId = ref(kinds.value.find(tool => tool.id === props.accent)?.id ?? kinds.value[0]?.id)
const kind = computed(() => kinds.value.find(tool => tool.id === kindId.value))

const title = ref('')
const text = ref('')
const date = ref('')
const time = ref('')
const problem = ref('')
const done = ref('')
const busy = ref(false)

const has = (field) => kind.value?.quickAdd.fields.includes(field)

function pick(id) {
  kindId.value = id
  problem.value = ''
  done.value = ''
}

async function add() {
  if (busy.value || !kind.value) return
  if (!title.value.trim()) {
    problem.value = 'Enter a title'
    titleRef.value?.focus()
    return
  }
  busy.value = true
  try {
    await kind.value.quickAdd.create(stores[kind.value.id], { title: title.value, text: text.value, date: date.value, time: time.value })
    done.value = `Added to ${kind.value.label}`
    title.value = text.value = date.value = time.value = problem.value = ''
  } catch {
    problem.value = 'Could not save. Check that the server is running and try again.'
  } finally {
    busy.value = false
  }
  await nextTick()
  titleRef.value?.focus()
}
</script>

<template>
  <div class="qa-backdrop" :style="{ '--accent': `var(--tool-${accent})` }" @mousedown.self="emit('close')">
    <div ref="panelRef" class="qa-panel" role="dialog" aria-modal="true" aria-labelledby="qa-title-h">
      <h3 id="qa-title-h" class="qa-heading">Quick add</h3>

      <p v-if="!kind" class="qa-empty">None of your tools takes a quick item. Switch on Notebook, Todos or Calendar in Tools.</p>

      <form v-else @submit.prevent="add">
        <div class="qa-kinds" role="radiogroup" aria-label="Add a">
          <label v-for="tool in kinds" :key="tool.id" class="qa-kind" :class="{ on: tool.id === kindId }">
            <input type="radio" name="qa-kind" :value="tool.id" :checked="tool.id === kindId" @change="pick(tool.id)" />
            {{ tool.quickAdd.label }}
          </label>
        </div>

        <label class="qa-field">
          <span>Title</span>
          <input ref="titleRef" v-model="title" class="qa-title" maxlength="200" autocomplete="off"
                 :aria-invalid="!!problem && !title.trim()" aria-describedby="qa-status" />
        </label>
        <label v-if="has('text')" class="qa-field">
          <span>Text, optional</span>
          <textarea v-model="text" class="qa-text" rows="3"></textarea>
        </label>
        <div v-if="has('date') || has('time')" class="qa-row">
          <label v-if="has('date')" class="qa-field">
            <span>{{ kind.quickAdd.dateLabel }}</span>
            <input v-model="date" type="date" class="qa-date" />
          </label>
          <label v-if="has('time')" class="qa-field">
            <span>Time, optional</span>
            <input v-model="time" type="time" class="qa-time" />
          </label>
        </div>

        <p id="qa-status" class="qa-status" :class="{ error: problem }" role="status">{{ problem || done }}</p>

        <div class="qa-foot">
          <button type="button" class="qa-close" @click="emit('close')">Done</button>
          <button type="submit" class="qa-add" :disabled="busy">Add</button>
        </div>
      </form>
    </div>
  </div>
</template>

<style scoped>
.qa-backdrop {
  position: fixed; inset: 0; z-index: 100;
  display: flex; align-items: center; justify-content: center;
  padding: 24px; background: rgb(28 17 9 / 0.55);
}
.qa-panel {
  width: min(460px, 100%); max-height: 100%; overflow-y: auto;
  padding: 22px 24px 18px; background: var(--raised); color: var(--text);
  border: 1px solid var(--raised-border); border-radius: 12px;
  box-shadow: 0 18px 40px rgb(0 0 0 / 0.35); font-family: var(--font);
}
.qa-heading { font-family: var(--font-hand); font-size: 30px; font-weight: 600; line-height: 1.1; margin-bottom: 12px; }
.qa-empty { color: var(--muted); }
.qa-kinds { display: flex; gap: 6px; margin-bottom: 12px; }
.qa-kind {
  position: relative; display: inline-flex; align-items: center; min-height: 2rem; padding: 0 14px; cursor: pointer;
  border: 1px solid var(--field-border); border-radius: 99px; font-size: var(--fs-sm);
}
.qa-kind input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
.qa-kind.on { background: var(--accent); color: var(--on-accent); border-color: var(--accent); }
.qa-kind:has(input:focus-visible) { outline: 2px solid var(--accent); outline-offset: 2px; }
.qa-field { display: flex; flex-direction: column; gap: 3px; margin-bottom: 10px; flex: 1; min-width: 0; font-size: var(--fs-sm); color: var(--muted); }
.qa-field input, .qa-field textarea {
  padding: 8px 10px; background: var(--white); color: var(--text);
  border: 1px solid var(--field-border); border-radius: var(--radius-btn);
  font-family: var(--font); font-size: var(--fs-body); min-width: 0;
}
.qa-field input:focus-visible, .qa-field textarea:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
.qa-row { display: flex; gap: 10px; }
.qa-status { min-height: 1.4em; font-size: var(--fs-sm); color: var(--muted); margin: 0 0 8px; }
.qa-status.error { color: var(--danger); }
.qa-foot { display: flex; justify-content: flex-end; gap: 8px; }
.qa-add, .qa-close {
  height: var(--control-h); padding: 0 22px; cursor: pointer; border-radius: 8px;
  font-family: var(--font); font-size: var(--fs-sm); font-weight: 600;
}
.qa-add { background: var(--accent); color: var(--on-accent); border: 1px solid transparent; }
.qa-add:disabled { opacity: 0.6; cursor: default; }
.qa-close { background: transparent; color: var(--text); border: 1px solid var(--field-border); }
.qa-add:focus-visible, .qa-close:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

.layout.narrow .qa-backdrop { align-items: flex-end; padding: 0; }
.layout.narrow .qa-panel { width: 100%; max-height: 90%; border-radius: 16px 16px 0 0; }
</style>
