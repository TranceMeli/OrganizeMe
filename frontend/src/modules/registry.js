import notebook from './entries'
import drawing from './drawing'
import todo from './todo'
import code from './code'

/**
 * Every tool the app knows, in its default order. To add a tool, create its manifest and list it
 * here, see "Adding a tool" in CONTRIBUTING.md.
 */
export const tools = [notebook, drawing, todo, code]

export const toolById = (id) => tools.find(tool => tool.id === id)
