import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import BookCover from '@/components/BookCover.vue'

describe('BookCover', () => {
  it('is one button that says what it does', () => {
    const wrapper = mount(BookCover)
    expect(wrapper.element.tagName).toBe('BUTTON')
    // The name contains the words on the cover, so voice control can say what it sees
    expect(wrapper.attributes('aria-label')).toBe('OrganizeMe, open the book')
    expect(wrapper.attributes('type')).toBe('button')
  })

  it('shows the name in capitals', () => {
    const wrapper = mount(BookCover)
    expect(wrapper.find('.front-title').text()).toBe('ORGANIZEME')
  })

  it('writes any title in capitals', () => {
    expect(mount(BookCover, { props: { title: 'My Diary' } }).find('.front-title').text()).toBe('MY DIARY')
  })

  it('asks to open when it is clicked', async () => {
    const wrapper = mount(BookCover)
    await wrapper.trigger('click')
    expect(wrapper.emitted('open')).toHaveLength(1)
  })
})
