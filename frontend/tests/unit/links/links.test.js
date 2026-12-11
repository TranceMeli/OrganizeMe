import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

vi.mock('@/modules/links/services/linkService', () => ({
  getLinks: vi.fn(), createLink: vi.fn(), updateLink: vi.fn(), deleteLink: vi.fn()
}))
vi.mock('@/composables/useDialog', () => ({ confirmDialog: vi.fn() }))

import * as service from '@/modules/links/services/linkService'
import { confirmDialog } from '@/composables/useDialog'
import { useLinkStore } from '@/modules/links/stores/linkStore'
import LinksEditor from '@/modules/links/components/LinksEditor.vue'
import LinksList from '@/modules/links/components/LinksList.vue'
import links from '@/modules/links'

let pinia
let store
let wrapper

const link = (id, extra = {}) => ({ id, title: `Link ${id}`, url: `https://example.org/${id}`, note: '', collection: '', ...extra })

function setup(items = []) {
  pinia = createPinia()
  setActivePinia(pinia)
  store = useLinkStore()
  store.links = items
  store.loaded = true
}

beforeEach(() => {
  vi.clearAllMocks()
  service.createLink.mockImplementation(async (b) => ({ id: 'new', ...b }))
  service.deleteLink.mockResolvedValue()
})
afterEach(() => wrapper?.unmount())

describe('linkStore', () => {
  it('loads the links', async () => {
    setup()
    service.getLinks.mockResolvedValue([link('a')])
    await store.fetchLinks()
    expect(store.links).toHaveLength(1)
  })

  it('groups links by collection, sorted by name, and puts the ones without a collection last', () => {
    setup([link('1', { collection: 'work' }), link('2'), link('3', { collection: 'Archive' }), link('4', { collection: 'work' })])
    expect(store.groups.map(g => [g.label, g.links.map(l => l.id)])).toEqual([
      ['Archive', ['3']], ['work', ['1', '4']], ['No collection', ['2']]
    ])
    expect(store.collections).toEqual(['Archive', 'work'])
  })

  it('saves a link with the address as the parser writes it, and the host as the title when there is none', async () => {
    setup()
    expect(await store.createLink({ url: ' HTTPS://Example.org ', title: '', note: '  n  ', collection: ' Work ' })).toBe(true)
    expect(service.createLink).toHaveBeenCalledWith({ url: 'https://example.org/', title: 'example.org', note: 'n', collection: 'Work' })
    expect(store.links[0].id).toBe('new')
  })

  it('refuses an address that is not http or https, and does not even ask the server', async () => {
    setup()
    expect(await store.createLink({ url: 'javascript:alert(1)', title: 'x' })).toBe(false)
    expect(await store.createLink({ url: 'example.org', title: 'x' })).toBe(false)
    expect(service.createLink).not.toHaveBeenCalled()
    expect(store.links).toEqual([])
  })

  it('keeps the list when the server refuses', async () => {
    setup()
    service.createLink.mockRejectedValue(new Error('down'))
    await expect(store.createLink({ url: 'https://example.org' })).rejects.toThrow()
    expect(store.links).toEqual([])
  })

  it('asks before it deletes, and keeps the link after a no', async () => {
    setup([link('a'), link('b')])
    confirmDialog.mockResolvedValue(false)
    await store.deleteLink('a')
    expect(service.deleteLink).not.toHaveBeenCalled()
    confirmDialog.mockResolvedValue(true)
    await store.deleteLink('a')
    expect(service.deleteLink).toHaveBeenCalledWith('a')
    expect(store.links.map(l => l.id)).toEqual(['b'])
  })
})

describe('LinksEditor', () => {
  const mountEditor = () => (wrapper = mount(LinksEditor, { attachTo: document.body, global: { plugins: [pinia] } }))

  it('shows no message before anything is typed', () => {
    setup()
    mountEditor()
    expect(wrapper.find('.check').text()).toBe('')
  })

  it('checks the address while typing and says what is wrong or fine', async () => {
    setup()
    mountEditor()
    const input = wrapper.find('.link-url')
    await input.setValue('example.org')
    expect(wrapper.find('.check').text()).toContain('full address')
    expect(wrapper.find('.check').classes()).toContain('bad')
    expect(input.attributes('aria-invalid')).toBe('true')

    await input.setValue('javascript:alert(1)')
    expect(wrapper.find('.check').text()).toContain('http')

    await input.setValue('https://example.org/page')
    expect(wrapper.find('.check').text()).toBe('Address is fine: example.org')
    expect(wrapper.find('.check').classes()).toContain('ok')
    expect(input.attributes('aria-invalid')).toBe('false')
  })

  it('saves a link, clears the form but keeps the collection, and focuses the address', async () => {
    setup()
    mountEditor()
    await wrapper.find('.link-url').setValue('https://example.org/a')
    await wrapper.find('.link-title').setValue('Example')
    await wrapper.find('.link-collection').setValue('Work')
    await wrapper.find('.link-note').setValue('Read later')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(service.createLink).toHaveBeenCalledWith({ url: 'https://example.org/a', title: 'Example', note: 'Read later', collection: 'Work' })
    expect(wrapper.find('.link-url').element.value).toBe('')
    expect(wrapper.find('.link-title').element.value).toBe('')
    expect(wrapper.find('.link-collection').element.value).toBe('Work')
    expect(document.activeElement).toBe(wrapper.find('.link-url').element)
  })

  it('does not save a bad address, and says why with the focus on the field', async () => {
    setup()
    mountEditor()
    await wrapper.find('.link-url').setValue('javascript:alert(1)')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(service.createLink).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(wrapper.find('.link-url').element)
    expect(wrapper.find('.link-url').element.value).toBe('javascript:alert(1)')
  })

  it('asks for an address when the form is sent empty', async () => {
    setup()
    mountEditor()
    await wrapper.find('form').trigger('submit')
    expect(wrapper.find('.check').text()).toBe('Enter an address')
    expect(service.createLink).not.toHaveBeenCalled()
  })

  it('says so when saving fails and keeps what was typed', async () => {
    setup()
    service.createLink.mockRejectedValue(new Error('down'))
    mountEditor()
    await wrapper.find('.link-url').setValue('https://example.org')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.find('.check').text()).toContain('Could not save')
    expect(wrapper.find('.link-url').element.value).toBe('https://example.org')
  })

  it('suggests the collections that exist', () => {
    setup([link('1', { collection: 'Work' }), link('2', { collection: 'Home' })])
    mountEditor()
    expect(wrapper.findAll('#link-collections option').map(o => o.element.value)).toEqual(['Home', 'Work'])
  })

  it('names all of its fields', () => {
    setup()
    mountEditor()
    for (const field of wrapper.findAll('input, textarea')) expect(field.element.closest('label')?.textContent.trim(), field.html()).toBeTruthy()
  })
})

describe('LinksList', () => {
  const mountList = () => (wrapper = mount(LinksList, { global: { plugins: [pinia] } }))

  it('says so when there are no links', () => {
    setup()
    mountList()
    expect(wrapper.text()).toContain('No links yet')
  })

  it('shows the collections as groups with their number of links', () => {
    setup([link('1', { collection: 'Work' }), link('2', { collection: 'Work' }), link('3')])
    mountList()
    expect(wrapper.findAll('.group-name').map(h => h.text())).toEqual(['Work 2', 'No collection 1'])
  })

  it('opens a link in a new tab without giving the page access to this one', () => {
    setup([link('1', { title: 'Docs' })])
    mountList()
    const a = wrapper.find('a')
    expect(a.attributes('href')).toBe('https://example.org/1')
    expect(a.attributes('target')).toBe('_blank')
    expect(a.attributes('rel')).toBe('noopener noreferrer')
    expect(a.attributes('aria-label')).toBe('Docs, opens in a new tab')
    expect(wrapper.find('.host').text()).toBe('example.org')
  })

  it('never makes a link of an address that is not http or https, even if it is in the database', () => {
    setup([link('1', { url: 'javascript:alert(1)', title: 'Bad' }), link('2', { url: 'data:text/html,x', title: 'Worse' })])
    mountList()
    expect(wrapper.find('a').exists()).toBe(false)
    expect(wrapper.html()).not.toContain('javascript:')
    expect(wrapper.findAll('.host').map(h => h.text())).toEqual(['Not a web address', 'Not a web address'])
  })

  it('shows a note as text, not as HTML', () => {
    setup([link('1', { note: '<img src=x onerror=alert(1)>' })])
    mountList()
    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.find('.note').text()).toBe('<img src=x onerror=alert(1)>')
  })

  it('deletes after a confirmation', async () => {
    setup([link('1', { title: 'Docs' })])
    confirmDialog.mockResolvedValue(true)
    mountList()
    await wrapper.find('[aria-label="Delete Docs"]').trigger('click')
    await flushPromises()
    expect(service.deleteLink).toHaveBeenCalledWith('1')
  })

  it('marks the link a search found', async () => {
    setup([link('1'), link('2')])
    mountList()
    store.highlight('2')
    await flushPromises()
    expect(wrapper.findAll('.row').map(r => r.classes().includes('found'))).toEqual([false, true])
  })
})

describe('links manifest', () => {
  it('starts hidden with Alt+6', () => {
    expect(links.defaultOn).toBe(false)
    expect(links.shortcut).toBe(6)
  })

  it('names the pages and counts the links', () => {
    setup([link('1')])
    expect(links.headings(store)).toEqual({ left: 'Save a link', right: 'Collections', count: '1 link' })
    store.links = [link('1'), link('2')]
    expect(links.headings(store).count).toBe('2 links')
  })

  it('searches title, address, note and collection, and the highlight follows the result', () => {
    setup([link('1', { title: 'Docs', note: 'about birds', collection: 'Nature' }), link('2')])
    expect(links.search(store, 'birds').map(r => r.id)).toEqual(['1'])
    expect(links.search(store, 'nature')[0].detail).toBe('Nature, https://example.org/1')
    expect(links.search(store, 'example.org/2').map(r => r.id)).toEqual(['2'])
    links.reveal(store, '2')
    expect(store.highlightId).toBe('2')
  })
})
