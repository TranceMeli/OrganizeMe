import { lazyPage } from '../lazyPage'
import { plural } from '@/utils/plural'
import { useEntryStore } from './stores/entryStore'
import { matches, snippet, stripTags } from '@/utils/search'

// How the notebook describes itself to the app. App.vue works through the registry and does not
// know any tool by name. Colours are the CSS tokens --tool-notebook and --tool-notebook-hover.
export default {
  id: 'notebook',
  label: 'Notebook',
  short: 'Write',
  description: 'Write notes in rich text or Markdown.',
  defaultOn: true,
  shortcut: 1,
  icon: 'M6 4h11a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM9 4v16M13 8h3M13 12h3',
  left: lazyPage(() => import('./components/EntryEditor.vue')),
  right: lazyPage(() => import('./components/EntryPreview.vue'), { quiet: true }),
  useStore: useEntryStore,
  load: (store) => store.fetchEntries(),
  count: (store) => store.entries.length,
  create: (store) => store.createEntry(),
  headings: (store) => ({ left: 'Today', right: 'Entries', count: plural(store.entries.length, 'entry', 'entries') }),
  quickAdd: {
    label: 'Note',
    fields: ['title', 'text'],
    create: (store, { title, text }) => store.createEntry({ title, text, open: false })
  },
  search: (store, query) => store.entries
    .filter(entry => matches(query, entry.title, stripTags(entry.content)))
    .map(entry => ({ id: entry.id, title: entry.title, detail: snippet(stripTags(entry.content), query) })),
  reveal: (store, id) => store.setActive(id),
  empty: { title: 'Your first page is waiting', text: 'Write a note. It is saved as you type.', action: 'New entry' }
}
