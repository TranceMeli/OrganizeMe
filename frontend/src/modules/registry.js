import notebook from './entries'
import drawing from './drawing'
import todo from './todo'
import code from './code'
import calendar from './calendar'
import links from './links'

/**
 * Every tool the app knows, in its default order. To add a tool, create its manifest and list it
 * here, see "Adding a tool" in CONTRIBUTING.md.
 */
export const tools = [notebook, drawing, todo, code, calendar, links]

export const toolById = (id) => tools.find(tool => tool.id === id)

/**
 * Starter sets for the tools dialog and the welcome page: a name, a line of explanation and the
 * ids of the tools it switches on. Only ids of tools that exist belong here, a test checks it.
 */
export const starterSets = [
  { id: 'writer', label: 'Writer', note: 'Notes and sketches', tools: ['notebook', 'drawing'] },
  { id: 'planner', label: 'Planner', note: 'Todos, calendar and notes', tools: ['todo', 'calendar', 'notebook'] },
  { id: 'developer', label: 'Developer', note: 'Code, todos and notes', tools: ['code', 'todo', 'notebook'] },
  { id: 'everything', label: 'Everything', note: 'Every tool', tools: tools.map(tool => tool.id) }
]
