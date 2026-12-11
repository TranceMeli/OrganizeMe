import { lazyPage } from '../lazyPage'
import { useTodoStore } from './stores/todoStore'

export default {
  id: 'todo',
  label: 'Todos',
  short: 'To do',
  description: 'Keep a list of things to do, with optional due dates.',
  defaultOn: true,
  shortcut: 3,
  icon: 'M5 7l2 2 3-3M5 15l2 2 3-3M13 8h6M13 16h6',
  left: lazyPage(() => import('./components/TodoEditor.vue')),
  right: lazyPage(() => import('./components/TodoPreview.vue'), { quiet: true }),
  useStore: useTodoStore,
  load: (store) => store.fetchTodos(),
  count: (store) => store.todos.length,
  // The todo editor already invites input, so "new" moves the cursor into its field
  create: () => document.querySelector('.new-input')?.focus(),
  headings: (store) => {
    const overdue = store.overdueTodos.length
    return { left: 'To do', right: 'Progress', count: `${store.openTodos.length} open${overdue ? `, ${overdue} overdue` : ''}` }
  },
  // No empty state: the editor with its input field is the invitation
  empty: null
}
