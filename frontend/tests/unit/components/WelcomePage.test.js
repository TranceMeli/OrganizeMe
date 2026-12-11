import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import WelcomePage from '@/components/WelcomePage.vue'
import { tools } from '@/modules/registry'

const make = () => mount(WelcomePage, { global: { plugins: [createPinia()] } })
const card = (wrapper, id) => wrapper.findAll('.tool-card')[tools.findIndex(t => t.id === id)]
const chosenIds = (wrapper) => tools.filter(t => card(wrapper, t.id).find('input').element.checked).map(t => t.id)

describe('WelcomePage', () => {
  it('has a card for every tool, with name and description', () => {
    const wrapper = make()
    expect(wrapper.findAll('.tool-card')).toHaveLength(tools.length)
    for (const tool of tools) {
      expect(card(wrapper, tool.id).text()).toContain(tool.label)
      expect(card(wrapper, tool.id).text()).toContain(tool.description)
    }
  })

  it('starts with Notebook and Todos chosen', () => {
    expect(chosenIds(make())).toEqual(['notebook', 'todo'])
  })

  it('toggles a tool with its card', async () => {
    const wrapper = make()
    await card(wrapper, 'code').find('input').setValue(true)
    expect(chosenIds(wrapper)).toEqual(['notebook', 'todo', 'code'])

    await card(wrapper, 'notebook').find('input').setValue(false)
    expect(chosenIds(wrapper)).toEqual(['todo', 'code'])
    expect(wrapper.find('.pg-sub:last-of-type').text()).toBeTruthy()
  })

  it('lets a starter set replace the whole selection', async () => {
    const wrapper = make()
    await wrapper.findAll('.starter').find(b => b.text().includes('Writer')).trigger('click')
    expect(chosenIds(wrapper)).toEqual(['notebook', 'drawing'])
  })

  it('marks the starter set that matches the selection', async () => {
    const wrapper = make()
    const pressed = () => wrapper.findAll('.starter').filter(b => b.attributes('aria-pressed') === 'true').map(b => b.text())
    // Notebook and Todos is not a set of its own
    expect(pressed()).toEqual([])

    await card(wrapper, 'todo').find('input').setValue(false)
    await card(wrapper, 'drawing').find('input').setValue(true)
    expect(pressed()).toEqual([expect.stringContaining('Writer')])
  })

  it('disables "Start writing" with nothing chosen, and says why', async () => {
    const wrapper = make()
    await card(wrapper, 'notebook').find('input').setValue(false)
    await card(wrapper, 'todo').find('input').setValue(false)

    expect(wrapper.find('.btn-start').attributes('disabled')).toBeDefined()
    expect(wrapper.find('#welcome-hint').text()).toContain('at least one tool')
    await wrapper.find('.btn-start').trigger('click')
    expect(wrapper.emitted('start')).toBeUndefined()
  })

  it('emits the chosen tools in the order of the registry, not of the clicks', async () => {
    const wrapper = make()
    await card(wrapper, 'code').find('input').setValue(true)
    await card(wrapper, 'drawing').find('input').setValue(true)
    await wrapper.find('.btn-start').trigger('click')

    expect(wrapper.emitted('start')[0][0]).toEqual(['notebook', 'drawing', 'todo', 'code'])
  })

  it('gives its two pages headings, and every checkbox a name through its card', () => {
    const wrapper = make()
    expect(wrapper.findAll('section').map(s => s.attributes('aria-labelledby'))).toEqual(['welcome-title', 'welcome-tools'])
    for (const label of wrapper.findAll('label.tool-card')) expect(label.text().length).toBeGreaterThan(3)
  })
})
