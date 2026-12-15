import { reactive, watch } from 'vue'

// Where the user moved the dividers: the share of the left page per tool, and the height of the
// item list per tool. It has its own storage key, because App.vue writes `organizeme-ui` as a whole.
const KEY = 'organizeme-layout'

export const SPLIT = { min: 0.3, max: 0.7, start: 0.5 }

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY))
    return { split: { ...saved?.split }, list: { ...saved?.list } }
  } catch {
    return { split: {}, list: {} }
  }
}

export const layoutPrefs = reactive(load())

watch(layoutPrefs, () => {
  try { localStorage.setItem(KEY, JSON.stringify(layoutPrefs)) } catch { /* storage can be blocked */ }
}, { deep: true })

const clamp = (value, min, max) => Math.min(max, Math.max(min, value))

/** The share of the left page for a tool, between 0.3 and 0.7. Anything else that was stored is ignored. */
export function getSplit(tool) {
  const value = layoutPrefs.split[tool]
  return typeof value === 'number' && Number.isFinite(value) ? clamp(value, SPLIT.min, SPLIT.max) : SPLIT.start
}

export function setSplit(tool, value) {
  const next = Math.round(clamp(value, SPLIT.min, SPLIT.max) * 1000) / 1000
  if (next === SPLIT.start) delete layoutPrefs.split[tool]
  else layoutPrefs.split[tool] = next
}

/** The height in pixels the user gave the list of a tool, or null for the automatic height. */
export function getListHeight(tool) {
  const value = layoutPrefs.list[tool]
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null
}

export function setListHeight(tool, px) {
  if (px === null || px === undefined) delete layoutPrefs.list[tool]
  else layoutPrefs.list[tool] = Math.round(px)
}
