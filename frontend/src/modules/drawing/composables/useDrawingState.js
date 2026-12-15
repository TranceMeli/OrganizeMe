import { markRaw, reactive, ref } from 'vue'
import { LINE_CAPS, MAX_SIZE, MIN_SIZE, parseDrawing } from '../drawingData'

// The state of the drawing that is open: tool, colour, brush, canvas size, strokes and pictures.
// It lives at module level, so the toolbar and the stage share it, like a small store without Pinia.
// The drawing store (Pinia) holds the saved drawings; the stage copies the open one in and out.

const MIN_IMAGE_SIZE = 30
const MAX_IMAGE_SIDE = 1600 // larger pictures are scaled down, so a drawing stays small enough to save
const DEFAULT_SIZE = { width: 800, height: 500 }

let counter = 1
const newId = (prefix) => `${prefix}-${Date.now().toString(36)}-${counter++}`

const tool = ref('pen')
const color = ref('#33291F')
const brushSize = ref(5)
const lineCap = ref('round')
const stageSize = reactive({ ...DEFAULT_SIZE })
const lines = reactive([])
const images = reactive([])
const selectedImageId = ref(null)
// Goes up whenever the user changed the drawing, so the stage knows when to save
const revision = ref(0)

let activeLineId = null
let loadToken = 0

const changed = () => { revision.value++ }
const clampSize = (value) => Math.min(MAX_SIZE, Math.max(MIN_SIZE, Math.round(value)))

function setTool(next) {
  tool.value = next
  selectedImageId.value = null
}

function setLineCap(cap) {
  if (LINE_CAPS.includes(cap)) lineCap.value = cap
}

function startLine(pos) {
  const id = newId('line')
  activeLineId = id
  lines.push({
    id,
    points: [pos.x, pos.y],
    stroke: color.value,
    strokeWidth: Number(brushSize.value),
    lineCap: lineCap.value,
    lineJoin: 'round',
    globalCompositeOperation: tool.value === 'eraser' ? 'destination-out' : 'source-over'
  })
}

function extendLine(pos) {
  if (!activeLineId) return
  const line = lines.find(entry => entry.id === activeLineId)
  if (!line) return
  const n = line.points.length
  if (line.points[n - 2] === pos.x && line.points[n - 1] === pos.y) return
  line.points = line.points.concat([pos.x, pos.y])
}

function endLine() {
  if (!activeLineId) return
  activeLineId = null
  changed()
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const element = new Image()
    element.onload = () => resolve(element)
    element.onerror = () => reject(new Error('The picture could not be read'))
    element.src = src
  })
}

// A picture that is larger than the limit is drawn smaller once, before it is stored
function shrink(element, src, type) {
  const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(element.width, element.height))
  if (scale === 1) return src
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(element.width * scale)
  canvas.height = Math.round(element.height * scale)
  const context = canvas.getContext?.('2d')
  if (!context) return src
  context.drawImage(element, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL(type === 'image/png' ? 'image/png' : 'image/jpeg', 0.9)
}

function readFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(new Error('The file could not be read'))
    reader.readAsDataURL(file)
  })
}

/** Puts a picture in the middle of the canvas and selects it. Rejects when the file is no picture. */
async function addImageFromFile(file) {
  if (!file?.type?.startsWith('image/')) throw new Error('Choose a picture file')
  let src = await readFile(file)
  const element = await loadImage(src)
  src = shrink(element, src, file.type)
  const picture = src === element.src ? element : await loadImage(src)

  const scale = Math.min((stageSize.width * 0.5) / picture.width, (stageSize.height * 0.5) / picture.height, 1)
  const width = picture.width * scale
  const height = picture.height * scale
  const id = newId('image')
  images.push({
    id, src, image: markRaw(picture),
    x: (stageSize.width - width) / 2, y: (stageSize.height - height) / 2, width, height, rotation: 0
  })
  selectedImageId.value = id
  changed()
  return id
}

function updateImageTransform(id, attrs) {
  const image = images.find(entry => entry.id === id)
  if (!image) return
  Object.assign(image, {
    x: attrs.x,
    y: attrs.y,
    width: Math.max(MIN_IMAGE_SIZE, attrs.width),
    height: Math.max(MIN_IMAGE_SIZE, attrs.height),
    rotation: attrs.rotation
  })
  changed()
}

const selectImage = (id) => { selectedImageId.value = id }
const deselectImage = () => { selectedImageId.value = null }

function removeSelectedImage() {
  const index = images.findIndex(entry => entry.id === selectedImageId.value)
  if (index !== -1) images.splice(index, 1)
  selectedImageId.value = null
  if (index !== -1) changed()
}

function resizeStage(width, height) {
  stageSize.width = clampSize(width)
  stageSize.height = clampSize(height)
}

const finishResize = () => changed()

function resetCanvas() {
  lines.splice(0, lines.length)
  images.splice(0, images.length)
  selectedImageId.value = null
  changed()
}

/**
 * Replaces the open drawing by a saved one. Nothing counts as a change by the user here.
 * `fallback` is the canvas size for a drawing that has none saved. A second call while the pictures
 * of the first are still loading wins, so a quick switch between drawings never mixes them.
 */
async function loadScene(data, fallback = DEFAULT_SIZE) {
  const token = ++loadToken
  const scene = parseDrawing(data)

  const loaded = await Promise.all(scene.images.map(async (entry) => {
    try { return { entry, element: await loadImage(entry.src) } } catch { return null }
  }))
  if (token !== loadToken) return

  const pictures = loaded.filter(Boolean).map(({ entry, element }) => ({
    id: entry.id || newId('image'),
    src: entry.src,
    image: markRaw(element),
    x: entry.x,
    y: entry.y,
    width: entry.width ?? element.width,
    height: entry.height ?? element.height,
    rotation: entry.rotation
  }))

  // A drawing from before this format gets a canvas that fits its picture
  const legacy = scene.images.length === 1 && scene.images[0].width === null && !scene.width
  stageSize.width = clampSize(scene.width ?? (legacy && pictures[0] ? Math.max(fallback.width, pictures[0].width) : fallback.width))
  stageSize.height = clampSize(scene.height ?? (legacy && pictures[0] ? Math.max(fallback.height, pictures[0].height) : fallback.height))

  activeLineId = null
  lines.splice(0, lines.length, ...scene.lines.map(line => ({ ...line, id: line.id || newId('line') })))
  images.splice(0, images.length, ...pictures)
  selectedImageId.value = null
}

/** For tests: back to the start. */
function resetState() {
  loadToken++
  activeLineId = null
  tool.value = 'pen'
  color.value = '#33291F'
  brushSize.value = 5
  lineCap.value = 'round'
  Object.assign(stageSize, DEFAULT_SIZE)
  lines.splice(0, lines.length)
  images.splice(0, images.length)
  selectedImageId.value = null
  revision.value = 0
}

export function useDrawingState() {
  return {
    tool, color, brushSize, lineCap, stageSize, lines, images, selectedImageId, revision,
    setTool, setLineCap, startLine, extendLine, endLine, addImageFromFile, updateImageTransform,
    selectImage, deselectImage, removeSelectedImage, resizeStage, finishResize, resetCanvas,
    loadScene, resetState
  }
}

export { DEFAULT_SIZE, MIN_IMAGE_SIZE, MAX_IMAGE_SIDE }
