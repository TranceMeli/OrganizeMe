<script setup>
// The canvas: strokes and pictures are Konva objects, so a picture can be moved, turned, resized or
// removed at any time, and the canvas can be resized without touching any pixel.
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import {
  Stage as VStage, Layer as VLayer, Line as VLine, Image as VImage, Rect as VRect, Transformer as VTransformer
} from 'vue-konva'
import { useDrawingStore } from '../stores/drawingStore'
import { useDrawingState } from '../composables/useDrawingState'
import { serializeDrawing } from '../drawingData'

const store = useDrawingStore()
const state = useDrawingState()
const {
  stageSize, lines, images, selectedImageId, revision,
  startLine, extendLine, endLine, updateImageTransform, selectImage, deselectImage, resizeStage, finishResize, loadScene
} = state

const areaRef = ref(null)
const stageRef = ref(null)
const transformerRef = ref(null)
const imageNodeRefs = new Map()

// The canvas is white, with the fine grain of rough paper. The grain is a small tile of faint grey
// speckles that repeats, so it costs nothing however large the canvas gets. It is part of the PNG
// that is downloaded. It is made once, with a fixed sequence, so every drawing has the same paper.
function makeGrain() {
  const size = 160
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const context = canvas.getContext?.('2d')
  if (!context) return null
  const image = context.createImageData(size, size)
  let seed = 20240611
  const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }
  for (let i = 0; i < image.data.length; i += 4) {
    const grey = 70 + Math.floor(random() * 60)
    image.data[i] = image.data[i + 1] = image.data[i + 2] = grey
    // most of the sheet stays clean; a speckle is faint
    image.data[i + 3] = random() < 0.55 ? Math.floor(random() * 16) : 0
  }
  context.putImageData(image, 0, 0)
  return canvas
}
const grain = makeGrain()

const backgroundConfig = reactive({ name: 'background', x: 0, y: 0, width: stageSize.width, height: stageSize.height, fill: 'white', listening: true })
const grainConfig = reactive({ name: 'grain', x: 0, y: 0, width: stageSize.width, height: stageSize.height, fillPatternImage: grain, fillPatternRepeat: 'repeat', listening: false })
watch(() => [stageSize.width, stageSize.height], ([width, height]) => {
  backgroundConfig.width = width
  backgroundConfig.height = height
  grainConfig.width = width
  grainConfig.height = height
})

// Strokes do not take pointer events, so a new stroke can start on top of an old one
const lineConfig = (line) => ({ ...line, listening: false })

const imageConfig = (image) => ({
  id: image.id, name: 'image', image: image.image,
  x: image.x, y: image.y, width: image.width, height: image.height, rotation: image.rotation, draggable: true
})

const transformerConfig = {
  rotateEnabled: true,
  keepRatio: false,
  borderStroke: '#8C5A2B',
  anchorStroke: '#8C5A2B',
  anchorFill: '#FFFBF2',
  boundBoxFunc: (oldBox, newBox) => (Math.abs(newBox.width) < 30 || Math.abs(newBox.height) < 30 ? oldBox : newBox)
}

const setImageRef = (id, el) => { if (el) imageNodeRefs.set(id, el); else imageNodeRefs.delete(id) }

function syncTransformer() {
  const transformer = transformerRef.value?.getNode()
  if (!transformer) return
  const id = selectedImageId.value
  const node = id ? imageNodeRefs.get(id)?.getNode() : null
  transformer.nodes(node ? [node] : [])
  transformer.getLayer()?.batchDraw()
}
watch(selectedImageId, () => nextTick(syncTransformer))

const pointer = () => stageRef.value.getNode().getPointerPosition()

function onPointerDown(event) {
  // A press on a picture or on one of its handles belongs to that picture, not to the pen
  const name = event.target.attrs.name ?? ''
  if (name === 'image' || name.includes('_anchor') || name === 'back') return
  deselectImage()
  startLine(pointer())
  event.evt.target.setPointerCapture?.(event.evt.pointerId)
}
const onPointerMove = () => extendLine(pointer())
const onPointerUp = () => endLine()

function onImageDragEnd(image, event) {
  updateImageTransform(image.id, { x: event.target.x(), y: event.target.y(), width: image.width, height: image.height, rotation: image.rotation })
}

function onImageTransformEnd(image, event) {
  const node = event.target
  const width = node.width() * node.scaleX()
  const height = node.height() * node.scaleY()
  node.scaleX(1)
  node.scaleY(1)
  updateImageTransform(image.id, { x: node.x(), y: node.y(), width, height, rotation: node.rotation() })
}

// ── Resizing the canvas: drag the handle in the corner, or use the arrow keys when it has the focus ──
let resizeStart = null
const KEY_STEP = 20

function resizeDown(event) {
  event.preventDefault()
  resizeStart = { x: event.clientX, y: event.clientY, width: stageSize.width, height: stageSize.height }
  event.currentTarget.setPointerCapture?.(event.pointerId)
  window.addEventListener('pointermove', resizeMove)
  window.addEventListener('pointerup', resizeUp)
}
function resizeMove(event) {
  if (!resizeStart) return
  resizeStage(resizeStart.width + event.clientX - resizeStart.x, resizeStart.height + event.clientY - resizeStart.y)
}
function resizeUp() {
  window.removeEventListener('pointermove', resizeMove)
  window.removeEventListener('pointerup', resizeUp)
  if (!resizeStart) return
  resizeStart = null
  finishResize()
}
function resizeKey(event) {
  const step = event.shiftKey ? KEY_STEP * 5 : KEY_STEP
  const delta = { ArrowRight: [step, 0], ArrowLeft: [-step, 0], ArrowDown: [0, step], ArrowUp: [0, -step] }[event.key]
  if (!delta) return
  event.preventDefault()
  resizeStage(stageSize.width + delta[0], stageSize.height + delta[1])
  finishResize()
}
onBeforeUnmount(() => {
  window.removeEventListener('pointermove', resizeMove)
  window.removeEventListener('pointerup', resizeUp)
})

// ── Opening and saving ──
// The canvas of a drawing without a saved size fills the page, but is never smaller than a handy minimum
function fitToArea() {
  const area = areaRef.value
  return { width: Math.max(320, (area?.clientWidth ?? 800) - 8), height: Math.max(260, Math.min(520, (area?.clientHeight ?? 500) - 8)) }
}

async function open() {
  await loadScene(store.activeDrawing?.data ?? '', fitToArea())
  await nextTick()
  syncTransformer()
}
watch(() => store.activeId, open)
onMounted(open)

function preview() {
  const transformer = transformerRef.value?.getNode()
  const wasVisible = transformer?.visible()
  transformer?.visible(false)
  const url = stageRef.value.getNode().toDataURL({ pixelRatio: 1 })
  transformer?.visible(wasVisible ?? true)
  return url
}

// The saved text is built when the user changes something, never when a drawing is only opened
// The preview is taken once the page has drawn the new stroke or picture, so it shows it too
watch(revision, async () => {
  const openId = store.activeId
  await nextTick()
  await new Promise(resolve => requestAnimationFrame(resolve))
  // Another drawing was opened in the meantime: its own scene is on the canvas now
  if (!store.activeDrawing || store.activeId !== openId) return
  const empty = !lines.length && !images.length
  store.saveData(serializeDrawing({ width: stageSize.width, height: stageSize.height, lines, images }, empty ? '' : preview()))
})

function exportPng() {
  const before = selectedImageId.value
  deselectImage()
  nextTick(() => {
    const link = document.createElement('a')
    link.download = `drawing_${Math.random().toString(36).slice(2, 10)}.png`
    link.href = stageRef.value.getNode().toDataURL({ pixelRatio: 2 })
    link.click()
    if (before) selectImage(before)
  })
}

defineExpose({ exportPng })

const wrapperStyle = computed(() => ({ width: stageSize.width + 'px', height: stageSize.height + 'px' }))
</script>

<template>
  <div ref="areaRef" class="stage-area">
    <div class="canvas-wrapper" :style="wrapperStyle">
      <div class="canvas" role="img" aria-label="Drawing canvas">
        <VStage
          ref="stageRef"
          :config="{ width: stageSize.width, height: stageSize.height }"
          @pointerdown="onPointerDown"
          @pointermove="onPointerMove"
          @pointerup="onPointerUp"
        >
          <VLayer>
            <VRect :config="backgroundConfig" />
            <VRect v-if="grain" :config="grainConfig" />
          </VLayer>
          <VLayer>
            <VLine v-for="line in lines" :key="line.id" :config="lineConfig(line)" />
          </VLayer>
          <VLayer>
            <VImage
              v-for="image in images"
              :key="image.id"
              :ref="(el) => setImageRef(image.id, el)"
              :config="imageConfig(image)"
              @pointerdown="selectImage(image.id)"
              @dragend="onImageDragEnd(image, $event)"
              @transformend="onImageTransformEnd(image, $event)"
            />
            <VTransformer ref="transformerRef" :config="transformerConfig" />
          </VLayer>
        </VStage>
      </div>

      <div
        class="resize-handle"
        role="button"
        tabindex="0"
        aria-label="Resize the canvas"
        title="Drag to resize the canvas, or use the arrow keys"
        @pointerdown="resizeDown"
        @keydown="resizeKey"
      ></div>
    </div>
    <p class="size" aria-live="off">{{ stageSize.width }} × {{ stageSize.height }}</p>
  </div>
</template>

<style scoped>
.stage-area {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 14px;
}

.canvas-wrapper {
  position: relative;
  border: 1px solid var(--field-border);
  border-radius: var(--radius-sm);
  overflow: hidden;
  touch-action: none;
  cursor: crosshair;
  background: white;
}

.canvas { width: 100%; height: 100%; }

.resize-handle {
  position: absolute;
  right: 2px;
  bottom: 2px;
  width: 20px;
  height: 20px;
  cursor: nwse-resize;
  touch-action: none;
  z-index: 10;
  opacity: 0.7;
  background-image: repeating-linear-gradient(135deg, var(--cover) 0 2px, transparent 2px 5px);
}
.resize-handle:hover,
.resize-handle:focus-visible { opacity: 1; }

.size { margin-top: 4px; font-size: var(--fs-cap); color: var(--muted); }
</style>
