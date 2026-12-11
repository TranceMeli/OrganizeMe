import { lazyPage } from '../lazyPage'
import { plural } from '@/utils/plural'
import { useDrawingStore } from './stores/drawingStore'
import { matches } from '@/utils/search'

export default {
  id: 'drawing',
  label: 'Drawing',
  short: 'Draw',
  description: 'Sketch ideas on a canvas.',
  defaultOn: true,
  shortcut: 2,
  icon: 'M4 20l4-1 11-11-3-3L5 16zM14 7l3 3',
  left: lazyPage(() => import('./components/DrawingCanvas.vue')),
  right: lazyPage(() => import('./components/DrawingPreview.vue'), { quiet: true }),
  useStore: useDrawingStore,
  load: (store) => store.fetchDrawings(),
  count: (store) => store.drawings.length,
  create: (store) => store.createDrawing(),
  headings: (store) => ({ left: 'Sketchpad', right: 'Gallery', count: plural(store.drawings.length, 'drawing', 'drawings') }),
  search: (store, query) => store.drawings
    .filter(drawing => matches(query, drawing.title))
    .map(drawing => ({ id: drawing.id, title: drawing.title, detail: '' })),
  reveal: (store, id) => store.setActive(id),
  empty: { title: 'Start your first sketch', text: 'Pick a pen and draw. Your sketches collect here.', action: 'New drawing' }
}
