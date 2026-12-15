<script setup>
import { ref } from 'vue'
import { useDrawingStore } from '../stores/drawingStore'
import { useDrawingState } from '../composables/useDrawingState'
import PageActions from '../../../components/PageActions.vue'
import DrawingToolbar from './DrawingToolbar.vue'
import DrawingStage from './DrawingStage.vue'
import { confirmDialog } from '@/composables/useDialog'

const store = useDrawingStore()
const { resetCanvas } = useDrawingState()

const stageRef = ref(null)
const problem = ref('')

async function clearCanvas() {
  const ok = await confirmDialog({
    title: 'Clear the canvas?',
    message: 'The drawing will be emptied. This cannot be undone.',
    confirmLabel: 'Clear'
  })
  if (ok) resetCanvas()
}
</script>

<template>
  <div class="editor-wrapper">

    <PageActions
      :disabled="!store.activeDrawing"
      @create="store.createDrawing"
      @delete="store.deleteDrawing()"
    />

    <div class="card">
      <DrawingToolbar @reset="clearCanvas" @save="stageRef?.exportPng()" @problem="problem = $event" />
      <p v-if="problem" class="problem" role="alert">
        {{ problem }} <button class="link" type="button" @click="problem = ''">Dismiss</button>
      </p>
      <DrawingStage ref="stageRef" />
    </div>

  </div>
</template>

<style scoped>
.editor-wrapper {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.card {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  background: var(--gray-card);
  border: 1px solid var(--gray-border);
  border-radius: 0 var(--radius-card) var(--radius-card) var(--radius-card);
  overflow: hidden;
}

.problem {
  margin: 8px 14px 0;
  padding: 6px 10px;
  color: var(--text);
  background: color-mix(in srgb, var(--danger) 10%, var(--white));
  border: 1px solid var(--danger);
  border-radius: var(--radius-sm);
  font-size: var(--fs-sm);
}

.link {
  margin-left: 8px;
  background: none;
  border: none;
  color: var(--text);
  text-decoration: underline;
  font: inherit;
  cursor: pointer;
}
</style>
