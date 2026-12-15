// What is saved for a drawing, in the `data` column of the drawings table.
//
// A drawing is saved as its objects, not as pixels: the strokes, the pictures that were put on the
// canvas, and the size of the canvas, as JSON text. Strokes can then be erased cleanly, and a
// picture can be moved, turned, resized or removed whenever the drawing is opened again.
// A preview PNG is saved with it, for the gallery.
//
// Drawings from before this format hold a PNG data URL. They still open: the PNG becomes a picture
// on the canvas that can be moved or removed.

export const VERSION = 2
export const MIN_SIZE = 200
export const MAX_SIZE = 4000
export const LINE_CAPS = ['butt', 'round', 'square']
const COMPOSITES = ['source-over', 'destination-out']

const isNumber = (value) => typeof value === 'number' && Number.isFinite(value)
const clamp = (value, min, max) => Math.min(max, Math.max(min, value))
// Only pictures that were embedded as data are loaded. A saved address is never fetched.
const isImageData = (value) => typeof value === 'string' && /^data:image\/(png|jpe?g|gif|webp|bmp);base64,/i.test(value)

function cleanLine(line) {
  if (!line || !Array.isArray(line.points) || line.points.length < 2 || !line.points.every(isNumber)) return null
  return {
    id: typeof line.id === 'string' ? line.id : '',
    points: line.points.length % 2 === 0 ? line.points : line.points.slice(0, -1),
    stroke: typeof line.stroke === 'string' && /^#[0-9a-f]{3,8}$/i.test(line.stroke) ? line.stroke : '#000000',
    strokeWidth: isNumber(line.strokeWidth) ? clamp(line.strokeWidth, 1, 200) : 5,
    lineCap: LINE_CAPS.includes(line.lineCap) ? line.lineCap : 'round',
    lineJoin: 'round',
    globalCompositeOperation: COMPOSITES.includes(line.globalCompositeOperation) ? line.globalCompositeOperation : 'source-over'
  }
}

function cleanImage(image) {
  if (!image || !isImageData(image.src)) return null
  return {
    id: typeof image.id === 'string' ? image.id : '',
    src: image.src,
    x: isNumber(image.x) ? image.x : 0,
    y: isNumber(image.y) ? image.y : 0,
    // null means "the size of the picture itself", used for a drawing from before this format
    width: isNumber(image.width) && image.width > 0 ? image.width : null,
    height: isNumber(image.height) && image.height > 0 ? image.height : null,
    rotation: isNumber(image.rotation) ? image.rotation : 0
  }
}

const emptyScene = () => ({ width: null, height: null, lines: [], images: [], preview: '' })

/** Reads the saved text. Anything that cannot be read gives an empty drawing, never an error. */
export function parseDrawing(data) {
  if (typeof data !== 'string' || !data) return emptyScene()

  if (data.startsWith('data:image/')) {
    const legacy = cleanImage({ src: data })
    return { ...emptyScene(), images: legacy ? [legacy] : [], preview: data }
  }

  try {
    const saved = JSON.parse(data)
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return emptyScene()
    return {
      width: isNumber(saved.width) ? clamp(Math.round(saved.width), MIN_SIZE, MAX_SIZE) : null,
      height: isNumber(saved.height) ? clamp(Math.round(saved.height), MIN_SIZE, MAX_SIZE) : null,
      lines: (Array.isArray(saved.lines) ? saved.lines : []).map(cleanLine).filter(Boolean),
      images: (Array.isArray(saved.images) ? saved.images : []).map(cleanImage).filter(Boolean),
      preview: isImageData(saved.preview) ? saved.preview : ''
    }
  } catch {
    return emptyScene()
  }
}

/** The text to save. A drawing without strokes and pictures is saved as '' (nothing drawn yet). */
export function serializeDrawing({ width, height, lines, images }, preview = '') {
  if (!lines.length && !images.length) return ''
  return JSON.stringify({
    v: VERSION,
    width: Math.round(width),
    height: Math.round(height),
    lines: lines.map(({ id, points, stroke, strokeWidth, lineCap, lineJoin, globalCompositeOperation }) =>
      ({ id, points, stroke, strokeWidth, lineCap, lineJoin, globalCompositeOperation })),
    images: images.map(({ id, src, x, y, width: w, height: h, rotation }) => ({ id, src, x, y, width: w, height: h, rotation })),
    preview
  })
}

/** The picture for the gallery, or '' when nothing is drawn. */
export function previewOf(data) {
  return parseDrawing(data).preview
}
