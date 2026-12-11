import { defineStore } from 'pinia'
import { confirmDialog } from '@/composables/useDialog'
import { checkAddress } from '@/utils/url'
import {
  getLinks,
  createLink as apiCreate,
  deleteLink as apiDelete
} from '../services/linkService'

export const NO_COLLECTION = 'No collection'

export const useLinkStore = defineStore('links', {
  state: () => ({
    links: [],
    loaded: false,
    // A link found by the search is marked in the list
    highlightId: null
  }),

  getters: {
    /** The names of the collections in use, sorted, for the suggestions in the form. */
    collections: (state) => [...new Set(state.links.map(link => link.collection).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' })),

    /** Links grouped by collection, collections sorted by name, links without one last. */
    groups() {
      const byName = new Map()
      for (const link of this.links) {
        const name = link.collection || ''
        if (!byName.has(name)) byName.set(name, [])
        byName.get(name).push(link)
      }
      return [...this.collections, ''].filter(name => byName.has(name)).map(name => ({
        name,
        label: name || NO_COLLECTION,
        links: byName.get(name)
      }))
    }
  },

  actions: {
    async fetchLinks() {
      this.links = await getLinks()
      this.loaded = true
    },

    /**
     * Saves a link. Returns false, and saves nothing, when the address is not allowed;
     * the backend would refuse it as well.
     */
    async createLink({ url, title, note, collection }) {
      const address = checkAddress(url)
      if (!address.ok) return false
      const saved = await apiCreate({
        url: address.url,
        title: title?.trim() || address.host,
        note: note?.trim() ?? '',
        collection: collection?.trim() ?? ''
      })
      this.links.unshift(saved)
      return true
    },

    async deleteLink(id) {
      const item = this.links.find(link => link.id === id)
      const ok = await confirmDialog({
        title: 'Delete link?',
        message: `“${item?.title || 'Untitled'}” will be deleted permanently.`
      })
      if (!ok) return
      await apiDelete(id)
      this.links = this.links.filter(link => link.id !== id)
    },

    highlight(id) { this.highlightId = id }
  }
})
