import { defineStore } from 'pinia'
import { confirmDialog } from '@/composables/useDialog'
import { dueStatus } from '@/utils/dates'
import {
  getTodos,
  createTodo as apiCreate,
  updateTodo as apiUpdate,
  deleteTodo as apiDelete
} from '../services/todoService'

export const useTodoStore = defineStore('todo', {
  state: () => ({
    todos: [],
    loaded: false,
    // Which open todos the list shows: 'all', 'today' or 'overdue'
    filter: 'all'
  }),

  getters: {
    // Todos with a due day come first, soonest first. The rest keep their order, newest first.
    openTodos:  (state) => {
      const open = state.todos.filter(t => !t.done)
      return [...open.filter(t => t.due).sort((a, b) => a.due.localeCompare(b.due)), ...open.filter(t => !t.due)]
    },
    doneTodos:  (state) => state.todos.filter(t => t.done),
    overdueTodos() { return this.openTodos.filter(t => dueStatus(t.due) === 'overdue') },
    todayTodos() { return this.openTodos.filter(t => dueStatus(t.due) === 'today') },
    /** The open todos that pass the chosen filter. */
    shownOpenTodos() {
      if (this.filter === 'overdue') return this.overdueTodos
      if (this.filter === 'today') return this.todayTodos
      return this.openTodos
    }
  },

  actions: {
    async fetchTodos() {
      const data = await getTodos()
      this.todos = data
      this.loaded = true
    },

    async createTodo(title, due) {
      if (!title?.trim()) return
      const saved = await apiCreate(due ? { title: title.trim(), due } : { title: title.trim() })
      this.todos.unshift(saved)
    },

    setFilter(filter) { this.filter = filter },

    /** Sets or clears (empty value) the due day of a todo. */
    async setDue(id, due) {
      const todo = this.todos.find(t => t.id === id)
      if (!todo) return
      todo.due = due || null
      await apiUpdate(todo)
    },

    async toggleDone(id) {
      const todo = this.todos.find(t => t.id === id)
      if (!todo) return
      // The checkbox flips immediately. If the request fails, the save indicator offers a retry.
      todo.done = !todo.done
      await apiUpdate(todo)
    },

    async updateTitle(id, title) {
      const todo = this.todos.find(t => t.id === id)
      if (!todo) return
      todo.title = title
      await apiUpdate(todo)
    },

    async deleteTodo(id) {
      const item = this.todos.find(t => t.id === id)
      const ok = await confirmDialog({
        title: 'Delete todo?',
        message: `“${item?.title || 'Untitled'}” will be deleted permanently.`
      })
      if (!ok) return
      await apiDelete(id)
      this.todos = this.todos.filter(t => t.id !== id)
    }
  }
})