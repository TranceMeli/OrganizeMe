import { lazyPage } from '../lazyPage'
import { plural } from '@/utils/plural'
import { matches } from '@/utils/search'
import { useLinkStore } from './stores/linkStore'

// The links tool describes itself to the app like every tool. Colours are the CSS tokens
// --tool-links and --tool-links-hover.
export default {
  id: 'links',
  label: 'Links',
  short: 'Save',
  description: 'Keep web addresses in collections. Nothing is loaded from them.',
  defaultOn: false,
  shortcut: 6,
  icon: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  left: lazyPage(() => import('./components/LinksEditor.vue')),
  right: lazyPage(() => import('./components/LinksList.vue'), { quiet: true }),
  useStore: useLinkStore,
  load: (store) => store.fetchLinks(),
  count: (store) => store.links.length,
  // The form is the invitation, so "new" moves the cursor into the address field
  create: () => document.querySelector('.link-url')?.focus(),
  headings: (store) => ({ left: 'Save a link', right: 'Collections', count: plural(store.links.length, 'link', 'links') }),
  search: (store, query) => store.links
    .filter(link => matches(query, link.title, link.url, link.note, link.collection))
    .map(link => ({ id: link.id, title: link.title, detail: link.collection ? `${link.collection}, ${link.url}` : link.url })),
  reveal: (store, id) => store.highlight(id),
  empty: null
}
