<script setup>
import { computed, ref } from 'vue'
import { useTodoStore } from '../stores/todoStore'
import DueChip from './DueChip.vue'

const store = useTodoStore()
const newTitle = ref('')
const newDue = ref('')

const filters = [['all', 'All'], ['today', 'Today'], ['overdue', 'Overdue']]
const counts = computed(() => ({ all: store.openTodos.length, today: store.todayTodos.length, overdue: store.overdueTodos.length }))
const hasDated = computed(() => store.openTodos.some(todo => todo.due))
const emptyText = { all: 'No open todos', today: 'Nothing due today', overdue: 'Nothing overdue' }

// A double click or a second Enter must not add the same todo twice while the first is being saved
let adding = false
async function addTodo() {
  if (adding || !newTitle.value.trim()) return
  adding = true
  try {
    await store.createTodo(newTitle.value, newDue.value)
    newTitle.value = ''
    newDue.value = ''
  } finally {
    adding = false
  }
}
</script>

<template>
  <div class="editor-wrapper">

    <div class="card">

      <div class="input-row">
        <input
          class="new-input"
          maxlength="200"
          aria-label="New todo"
          placeholder="New todo..."
          v-model="newTitle"
          @keydown.enter="addTodo"
        />
        <input
          class="new-due"
          type="date"
          aria-label="Due date, optional"
          v-model="newDue"
          @keydown.enter="addTodo"
        />
        <button class="add-btn" aria-label="Add todo" @click="addTodo">+</button>
      </div>

      <div class="section">
        <div class="section-label">Open</div>
        <div class="filters" role="group" aria-label="Show">
          <button
            v-for="[id, name] in filters"
            :key="id"
            class="filter"
            :class="{ 'filter-overdue': id === 'overdue' && store.overdueTodos.length }"
            :aria-pressed="store.filter === id"
            @click="store.setFilter(id)"
          >{{ `${name} ${counts[id]}` }}</button>
        </div>
        <p v-if="hasDated" class="sort-hint">Sorted by due date, todos without a date come last.</p>
        <div class="todo-list">
          <div
            v-for="todo in store.shownOpenTodos"
            :key="todo.id"
            class="todo-item"
          >
            <input
              type="checkbox"
              class="checkbox"
              :aria-label="`Done: ${todo.title}`"
              :checked="todo.done"
              @change="store.toggleDone(todo.id)"
            />
            <input
              class="todo-title"
              maxlength="200"
              aria-label="Todo title"
              :value="todo.title"
              @change="store.updateTitle(todo.id, $event.target.value)"
            />
            <DueChip :due="todo.due" />
            <input
              type="date"
              class="todo-due"
              :aria-label="`Due date of ${todo.title}`"
              :value="todo.due ?? ''"
              @change="store.setDue(todo.id, $event.target.value)"
            />
            <button class="del-btn" title="Delete" aria-label="Delete" @click="store.deleteTodo(todo.id)">
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor"
                   stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-12M9 7V4h6v3" />
              </svg>
            </button>
          </div>
          <div v-if="!store.shownOpenTodos.length" class="empty">
            {{ emptyText[store.filter] }}
          </div>
        </div>
      </div>

      <div class="section">
        <div class="section-label">Done</div>
        <div class="todo-list">
          <div
            v-for="todo in store.doneTodos"
            :key="todo.id"
            class="todo-item done"
          >
            <input
              type="checkbox"
              class="checkbox"
              :aria-label="`Done: ${todo.title}`"
              :checked="todo.done"
              @change="store.toggleDone(todo.id)"
            />
            <input
              class="todo-title"
              maxlength="200"
              aria-label="Todo title"
              :value="todo.title"
              @change="store.updateTitle(todo.id, $event.target.value)"
            />
            <button class="del-btn" title="Delete" aria-label="Delete" @click="store.deleteTodo(todo.id)">
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor"
                   stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-12M9 7V4h6v3" />
              </svg>
            </button>
          </div>
          <div v-if="!store.doneTodos.length" class="empty">
            Nothing done yet
          </div>
        </div>
      </div>

    </div>
  </div>
</template>

<style scoped>
.editor-wrapper {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.card {
  flex: 1;
  display: flex;
  flex-direction: column;
  background: var(--gray-card);
  border: 1px solid var(--gray-border);
  border-radius: var(--radius-card);
  overflow: hidden;
  padding: 16px;
  gap: 16px;
}

.input-row {
  display: flex;
  gap: 8px;
}

.new-input {
  flex: 1;
  padding: 8px 12px;
  border: 1px solid var(--gray-border);
  border-radius: var(--radius-btn);
  background: var(--white);
  font-family: var(--font);
  font-size: var(--fs-body);
  color: var(--text);
}

.new-input::placeholder { color: var(--muted); }

.new-due {
  padding: 8px 8px;
  border: 1px solid var(--gray-border);
  border-radius: var(--radius-btn);
  background: var(--white);
  font-family: var(--font);
  font-size: var(--fs-sm);
  color: var(--text);
  width: 9.5rem;
  min-width: 0;
}

.sort-hint { margin: 0; font-size: var(--fs-sm); color: var(--muted); }
.filters { display: flex; gap: 6px; flex-wrap: wrap; }

.filter {
  min-height: 1.75rem;
  padding: 2px 12px;
  background: var(--white);
  color: var(--text);
  border: 1px solid var(--field-border);
  border-radius: 99px;
  font-family: var(--font);
  font-size: var(--fs-sm);
  cursor: pointer;
}

.filter[aria-pressed="true"] { background: var(--blue); color: var(--on-accent); border-color: var(--blue); }
.filter-overdue:not([aria-pressed="true"]) { color: var(--danger); border-color: var(--danger); font-weight: bold; }

.todo-due {
  width: 8.5rem;
  min-width: 0;
  flex: none;
  border: 1px solid transparent;
  background: transparent;
  color: var(--muted);
  font-family: var(--font);
  font-size: var(--fs-sm);
  border-radius: var(--radius-sm);
  min-height: 1.75rem;
}

.todo-due:hover, .todo-due:focus { border-color: var(--field-border); }

.add-btn {
  padding: 8px 16px;
  background: var(--blue);
  color: var(--on-accent);
  border: none;
  border-radius: var(--radius-btn);
  font-size: 20px;
  cursor: pointer;
  font-weight: bold;
}

.add-btn:hover { background: var(--blue-dark); }

.section {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.section-label {
  font-size: var(--fs-cap);
  font-weight: bold;
  color: var(--muted);
  text-transform: uppercase;
  letter-spacing: 1px;
}

.todo-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.todo-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
  background: var(--white);
  border: 1px solid var(--gray-border);
  border-radius: var(--radius-sm);
}

.todo-item.done .todo-title {
  text-decoration: line-through;
  color: var(--muted);
}

.checkbox {
  width: 1.25rem;
  height: 1.25rem;
  cursor: pointer;
  accent-color: var(--blue);
  flex-shrink: 0;
}

.todo-title {
  flex: 1;
  border: none;
  background: transparent;
  font-family: var(--font);
  font-size: var(--fs-body);
  color: var(--text);
}

.del-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 2rem;
  height: 2rem;
  background: transparent;
  border: none;
  cursor: pointer;
  color: var(--muted);
  border-radius: 6px;
  opacity: 0;
}

.del-btn:hover { color: var(--text); background: var(--gray-card); }
.del-btn:focus-visible { opacity: 1; outline: 2px solid var(--blue); }

.todo-item:hover .del-btn,
.todo-item:focus-within .del-btn {
  opacity: 1;
}

.empty {
  font-size: var(--fs-sm);
  color: var(--muted);
  padding: 8px 12px;
}
</style>