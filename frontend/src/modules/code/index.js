import { lazyPage } from '../lazyPage'
import { useCodeStore } from './stores/codeStore'
import { matches, snippet } from '@/utils/search'

export default {
  id: 'code',
  label: 'Code',
  short: 'Code',
  description: 'Save code snippets with highlighting.',
  defaultOn: true,
  shortcut: 4,
  icon: 'M8 8l-4 4 4 4M16 8l4 4-4 4M13 6l-2 12',
  // The editor pulls in Monaco, the largest library of the app, so it loads only with this tool
  left: lazyPage(() => import('./components/CodeEditor.vue')),
  right: lazyPage(() => import('./components/CodePreview.vue'), { quiet: true }),
  useStore: useCodeStore,
  load: (store) => store.fetchSnippets(),
  count: (store) => store.snippets.length,
  create: (store) => store.createSnippet(),
  headings: (store) => ({ left: 'Snippet', right: 'Snippets', count: `${store.snippets.length} saved` }),
  search: (store, query) => store.snippets
    .filter(item => matches(query, item.title, item.code, item.language))
    .map(item => ({ id: item.id, title: item.title, detail: snippet(item.code ?? '', query) })),
  reveal: (store, id) => store.setActive(id),
  empty: { title: 'Save your first snippet', text: 'Keep code you reuse, with highlighting.', action: 'New snippet' }
}
