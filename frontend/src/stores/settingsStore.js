import { defineStore } from 'pinia'
import { tools as registry } from '@/modules/registry'
import { getSettings, saveSettings } from '@/services/settingsService'
import { debounceById } from '@/utils/debounce'

// The last settings the server sent. They let the tabs appear while the server is slow or away.
const CACHE_KEY = 'organizeme-tools'
const known = new Set(registry.map(tool => tool.id))

function defaults() {
  const defaultOn = registry.filter(tool => tool.defaultOn).map(tool => tool.id)
  return {
    order: registry.map(tool => tool.id),
    enabled: defaultOn.length ? defaultOn : [registry[0].id],
    seen: defaultOn,
    welcomed: false
  }
}

const unique = (ids) => [...new Set(ids)]

/**
 * Turns saved settings into a state this version of the app can use.
 * - ids the registry does not know are dropped, so a tool that was removed cannot break the app
 * - tools the registry has but the settings do not mention are new: they are listed last and
 *   start hidden, so an update never changes what a diary shows
 * - at least one tool stays enabled
 */
function normalize(raw) {
  const base = defaults()
  if (!raw || typeof raw !== 'object') return base

  const saved = Array.isArray(raw.order) ? raw.order.filter(id => known.has(id)) : []
  const order = unique([...saved, ...base.order])

  const enabled = (Array.isArray(raw.enabled) ? raw.enabled : []).filter(id => order.includes(id))
  const seen = (Array.isArray(raw.seen) ? raw.seen : []).filter(id => known.has(id))

  return {
    order,
    enabled: enabled.length ? unique(enabled) : base.enabled,
    seen: unique(seen),
    welcomed: raw.welcomed === true
  }
}

function readCache() {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY)) } catch { return null }
}

function writeCache(tools) {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(tools)) } catch { /* storage can be blocked */ }
}

export const useSettingsStore = defineStore('settings', {
  state: () => ({
    ...normalize(readCache()),
    loaded: false
  }),

  getters: {
    // The tabs, in the user's order
    enabledIds: (state) => state.order.filter(id => state.enabled.includes(id)),
    // Tools that exist in this version but whose "New" badge has not been dismissed yet
    unseenIds: (state) => state.order.filter(id => !state.seen.includes(id)),
    snapshot: (state) => ({
      order: [...state.order],
      enabled: [...state.enabled],
      seen: [...state.seen],
      welcomed: state.welcomed
    })
  },

  actions: {
    async load() {
      const data = await getSettings()
      // Nothing saved yet means a new diary: it starts with the defaults, which are not saved
      // until the user chooses something
      this.apply(data?.tools)
      if (data?.tools) writeCache(this.snapshot)
      this.loaded = true
    },

    apply(raw) {
      Object.assign(this, normalize(raw))
    },

    _persist() {
      writeCache(this.snapshot)
      this._debouncedSave(this.snapshot)
    },

    _debouncedSave: debounceById(async (tools) => {
      await saveSettings(tools)
    }, 500, () => 'settings'),

    /** Shows or hides a tool. The last visible tool cannot be hidden; returns whether anything changed. */
    toggle(id) {
      if (!known.has(id)) return false

      if (this.enabled.includes(id)) {
        if (this.enabledIds.length === 1) return false
        this.enabled = this.enabled.filter(other => other !== id)
      } else {
        this.enabled = [...this.enabled, id]
      }
      this._persist()
      return true
    },

    /** Moves a visible tool one place up or down among the visible tools. */
    move(id, direction) {
      const visible = this.enabledIds
      const from = visible.indexOf(id)
      const to = direction === 'up' ? from - 1 : from + 1
      if (from === -1 || to < 0 || to >= visible.length) return false

      // Swap places in the full order, so hidden tools keep their position
      const order = [...this.order]
      const a = order.indexOf(id)
      const b = order.indexOf(visible[to])
      ;[order[a], order[b]] = [order[b], order[a]]
      this.order = order
      this._persist()
      return true
    },

    /** Shows exactly these tools, for example a starter set. Unknown ids are ignored. */
    setEnabled(ids) {
      const chosen = unique(ids).filter(id => known.has(id))
      if (chosen.length === 0) return false
      this.enabled = chosen
      this._persist()
      return true
    },

    /** The end of the welcome page: remember the choice and that the page was shown. */
    complete(ids) {
      if (!this.setEnabled(ids)) return false
      this.welcomed = true
      this.seen = unique([...this.seen, ...this.enabled])
      this._persist()
      return true
    },

    markSeen(ids) {
      const next = unique([...this.seen, ...ids.filter(id => known.has(id))])
      if (next.length === this.seen.length) return
      this.seen = next
      this._persist()
    }
  }
})
