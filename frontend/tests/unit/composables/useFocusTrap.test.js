import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { useFocusTrap } from '@/composables/useFocusTrap'

// A dialog that is created by the click that opens it (v-if), in a browser that does not focus a
// clicked button (Safari, Firefox on macOS): the focus must still return to that button.
const Dialog = defineComponent({
  emits: ['close'],
  setup(_, { emit }) {
    const panel = ref(null)
    useFocusTrap({ isOpen: () => true, panelRef: panel, onEscape: () => emit('close') })
    return () => h('div', { ref: panel, role: 'dialog' }, [h('button', { class: 'inside' }, 'Inside')])
  }
})

const Host = defineComponent({
  setup() {
    const open = ref(false)
    return () => h('div', [
      h('button', { class: 'opener', onClick: () => { open.value = true } }, 'Open'),
      open.value ? h(Dialog, { onClose: () => { open.value = false } }) : null
    ])
  }
})

let wrapper
afterEach(() => wrapper?.unmount())

const press = (el) => el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))

describe('useFocusTrap', () => {
  it('returns the focus to the button that opened the dialog, also when the browser did not focus it', async () => {
    wrapper = mount(Host, { attachTo: document.body })
    const opener = wrapper.find('.opener').element
    expect(document.activeElement).toBe(document.body)

    press(opener) // the press happens before the dialog exists
    opener.click() // a click that does not move the focus, as in Safari
    await nextTick()
    await nextTick()
    expect(document.activeElement).toBe(wrapper.find('.inside').element)

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await nextTick()
    await nextTick()
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(document.activeElement).toBe(opener)
  })

  it('does not jump back to an old click when the dialog was opened with the keyboard', async () => {
    wrapper = mount(Host, { attachTo: document.body })
    const opener = wrapper.find('.opener').element
    press(opener)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'q', altKey: true, bubbles: true }))

    opener.click()
    await nextTick()
    await nextTick()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await nextTick()
    await nextTick()
    expect(document.activeElement).toBe(document.body)
  })

  it('returns the focus to the focused button, when the browser focuses it', async () => {
    wrapper = mount(Host, { attachTo: document.body })
    const opener = wrapper.find('.opener').element
    opener.focus()
    opener.click()
    await nextTick()
    await nextTick()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await nextTick()
    await nextTick()
    expect(document.activeElement).toBe(opener)
  })
})
