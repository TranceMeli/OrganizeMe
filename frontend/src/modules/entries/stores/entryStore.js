import { defineStore } from 'pinia'
import { debounceById } from '@/utils/debounce'
import { confirmDialog } from '@/composables/useDialog'
import {
  getEntries,
  createEntry as apiCreate,
  updateEntry as apiUpdate,
  deleteEntry as apiDelete
} from '../services/entryService'

export const useEntryStore = defineStore('entry', {
  state: () => ({
    entries: [],
    activeId: null,
    loaded: false
  }),

  getters: {
    activeEntry: (state) =>
      state.entries.find(e => e.id === state.activeId) || null
  },

  actions: {
    async fetchEntries() {
      const data = await getEntries()
      this.entries = data
      this.activeId = data[0]?.id || null
      this.loaded = true
    },

    /**
     * Creates a page and opens it. Quick add passes a title and a text, and `open: false` so the
     * page being written stays where it is.
     */
    async createEntry({ title, text, open = true } = {}) {
      const number = this.entries.length + 1
      const paragraphs = (text ?? '').trim().split(/\n+/).filter(Boolean)
        .map(line => `<p>${line.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>`)
      const saved = await apiCreate({
        title: title?.trim() || `Entry ${number}`,
        content: paragraphs.join('') || '<p></p>',
        mode: 'richtext'
      })
      this.entries.unshift(saved)
      if (open) this.activeId = saved.id
    },

    async deleteEntry(id = this.activeId) {
      if (!id) return
      const item = this.entries.find(e => e.id === id)
      const ok = await confirmDialog({
        title: 'Delete entry?',
        message: `“${item?.title || 'Untitled'}” will be deleted permanently.`
      })
      if (!ok) return
      await apiDelete(id)
      this.entries = this.entries.filter(e => e.id !== id)
      this.activeId = this.entries[0]?.id || null
    },

    setActive(id) {
      this.activeId = id
    },

    _debouncedSave: debounceById(async (entry) => {
      await apiUpdate(entry)
    }, 500),

    updateTitle(title) {
      const e = this.activeEntry
      if (!e) return
      e.title = title
      this._debouncedSave({ ...e })
    },

    updateContent(content) {
      const e = this.activeEntry
      if (!e) return
      e.content = content
      this._debouncedSave({ ...e })
    },

    updateMode(mode) {
      const e = this.activeEntry
      if (!e) return
      e.mode = mode
      // HTML and Markdown cannot be converted into each other, so a mode switch starts with an empty entry
      e.content = mode === 'markdown' ? '' : '<p></p>'
      this._debouncedSave({ ...e })
    }
  }
})