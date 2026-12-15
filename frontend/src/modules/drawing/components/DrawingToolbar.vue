<script setup>
import { ref } from 'vue'
import { useDrawingState } from '../composables/useDrawingState'

const emit = defineEmits(['reset', 'save', 'problem'])

const {
  tool, color, brushSize, lineCap, selectedImageId,
  setTool, setLineCap, addImageFromFile, removeSelectedImage
} = useDrawingState()

const fileInput = ref(null)

function openFilePicker() {
  fileInput.value.value = ''
  fileInput.value.click()
}

async function onFileChosen(event) {
  const file = event.target.files[0]
  if (!file) return
  try {
    await addImageFromFile(file)
  } catch (err) {
    emit('problem', err.message)
  }
}

const caps = [
  { id: 'butt', label: 'Butt cap' },
  { id: 'round', label: 'Round cap' },
  { id: 'square', label: 'Square cap' }
]
</script>

<template>
  <div class="toolbar" role="toolbar" aria-label="Drawing tools">
    <div class="group" role="group" aria-label="Drawing tool">
      <button type="button" class="icon-btn" :class="{ active: tool === 'pen' }" title="Pen" aria-label="Pen"
              :aria-pressed="tool === 'pen'" @click="setTool('pen')">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"
             stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l4-1 11-11-3-3L5 16zM14 7l3 3" /></svg>
      </button>
      <button type="button" class="icon-btn" :class="{ active: tool === 'eraser' }" title="Eraser" aria-label="Eraser"
              :aria-pressed="tool === 'eraser'" @click="setTool('eraser')">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"
             stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 20h-10.5l-4.2-4.3a1 1 0 0 1 0-1.4l10-10a1 1 0 0 1 1.4 0l5 5a1 1 0 0 1 0 1.4L9.1 20.2" /></svg>
      </button>
    </div>

    <div class="group" aria-label="Drawing options">
      <label class="option" title="Color">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"
             stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18c1.1 0 2-.9 2-2 0-.5-.2-1-.5-1.3-.3-.3-.5-.8-.5-1.2 0-1.1.9-2 2-2h2.4A3.6 3.6 0 0 0 21 10.9C21 6.5 17 3 12 3z" /></svg>
        <span class="sr-only">Color</span>
        <input type="color" v-model="color" class="color-input" aria-label="Color" />
      </label>

      <label class="option" title="Brush size">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M4 5h16v1H4zM4 10h16v3H4zM4 16h16v5H4z" /></svg>
        <span class="sr-only">Brush size</span>
        <input type="range" min="1" max="50" step="1" v-model.number="brushSize" class="range" aria-label="Brush size" />
        <span class="value" aria-hidden="true">{{ brushSize }}</span>
      </label>
    </div>

    <div class="group" role="group" aria-label="Line cap">
      <button v-for="cap in caps" :key="cap.id" type="button" class="icon-btn" :class="{ active: lineCap === cap.id }"
              :title="cap.label" :aria-label="cap.label" :aria-pressed="lineCap === cap.id" @click="setLineCap(cap.id)">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <rect v-if="cap.id === 'butt'" x="4" y="8" width="16" height="8" />
          <circle v-else-if="cap.id === 'round'" cx="12" cy="12" r="8" />
          <rect v-else x="5" y="5" width="14" height="14" />
        </svg>
      </button>
    </div>

    <div class="group" role="group" aria-label="Picture">
      <button type="button" class="icon-btn" title="Insert image" aria-label="Insert image" @click="openFilePicker">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"
             stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 8h.01M12 20H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v7M4 15l4-4c.9-.8 2.1-.8 3 0l4 4M16 19h6M19 16v6" /></svg>
      </button>
      <button v-if="selectedImageId" type="button" class="icon-btn" title="Remove selected image"
              aria-label="Remove selected image" @click="removeSelectedImage">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"
             stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18M10 4h8a2 2 0 0 1 2 2v8M4 6v12a2 2 0 0 0 2 2h12M4 15l4-4c.9-.8 2.1-.8 3 0l3 3" /></svg>
      </button>
      <input ref="fileInput" type="file" accept="image/*" hidden aria-label="Choose a picture" @change="onFileChosen" />
    </div>

    <div class="group end" role="group" aria-label="Actions">
      <button type="button" class="icon-btn" title="Clear canvas" aria-label="Clear canvas" @click="emit('reset')">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"
             stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-12M9 7V4h6v3" /></svg>
      </button>
      <button type="button" class="icon-btn" title="Save as PNG" aria-label="Save as PNG" @click="emit('save')">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"
             stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2M7 11l5 5 5-5M12 4v12" /></svg>
      </button>
    </div>
  </div>
</template>

<style scoped>
.toolbar {
  display: flex;
  align-items: center;
  gap: 10px 14px;
  flex-wrap: wrap;
  padding: 8px 14px;
  border-bottom: 1px solid var(--gray-border);
}

.group {
  display: flex;
  align-items: center;
  gap: 6px;
  padding-right: 14px;
  border-right: 1px solid var(--gray-border);
}
.group:last-child { border-right: none; padding-right: 0; }
.group.end { margin-left: auto; }

.icon-btn {
  width: 38px;
  height: 38px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  background: var(--white);
  color: var(--text);
  border: 1px solid var(--field-border);
  border-radius: var(--radius-btn);
  cursor: pointer;
}
.icon-btn:hover { background: var(--gray-bg); }
.icon-btn.active { background: var(--tool); border-color: var(--tool); color: var(--on-accent); }

.option { display: flex; align-items: center; gap: 6px; color: var(--text); }

.color-input {
  width: 34px;
  height: 30px;
  padding: 2px;
  border: 1px solid var(--field-border);
  border-radius: var(--radius-sm);
  background: var(--white);
  cursor: pointer;
}

.range { width: 100px; accent-color: var(--tool); cursor: pointer; }
.value { min-width: 1.6em; font-size: var(--fs-sm); color: var(--muted); text-align: right; }

.sr-only {
  position: absolute;
  width: 1px; height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}
</style>
