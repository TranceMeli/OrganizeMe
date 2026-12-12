import { nextTick, onBeforeUnmount, watch } from 'vue'

// Safari and Firefox on macOS do not focus a button when it is clicked, so document.activeElement
// would be <body> and the focus could not return to the control that opened the dialog.
// The last pressed control is remembered as a fallback.
const CONTROLS = 'button, a[href], input, select, textarea, [tabindex]'

// The press has to be noticed before a dialog exists: a dialog that is created by the click that
// opens it (v-if) would start listening too late. So one listener watches the whole page.
// A key press clears it, so a dialog opened with a shortcut never jumps back to an old click.
let lastPressed = null
if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', (event) => { lastPressed = event.target.closest?.(CONTROLS) ?? null }, true)
  document.addEventListener('keydown', () => { lastPressed = null }, true)
}
const FOCUSABLE = 'button:not([disabled]), input:not([disabled])'

/**
 * Keeps the keyboard inside a modal dialog while it is open: Tab wraps around, Escape asks to
 * close, the first control gets the focus, and the focus goes back to the opener afterwards.
 *
 * @param isOpen        function returning whether the dialog is open
 * @param panelRef      ref to the dialog panel element
 * @param onEscape      called when Escape is pressed
 * @param initialFocus  selector of the control that gets the focus first (default: the first one)
 */
export function useFocusTrap({ isOpen, panelRef, onEscape, initialFocus }) {
  let previouslyFocused = null

  function onKeydown(e) {
    if (e.key === 'Escape') {
      e.preventDefault()
      onEscape()
      return
    }
    if (e.key === 'Tab' && panelRef.value) {
      const focusable = panelRef.value.querySelectorAll(FOCUSABLE)
      if (!focusable.length) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }
  }

  watch(isOpen, async (open) => {
    if (open) {
      const active = document.activeElement
      previouslyFocused = active && active !== document.body ? active : lastPressed
      document.addEventListener('keydown', onKeydown)
      await nextTick()
      const target = (initialFocus && panelRef.value?.querySelector(initialFocus)) || panelRef.value?.querySelector(FOCUSABLE)
      target?.focus()
    } else {
      document.removeEventListener('keydown', onKeydown)
      previouslyFocused?.focus?.()
      previouslyFocused = null
    }
  }, { immediate: true, flush: 'post' })

  onBeforeUnmount(() => {
    // A dialog that is removed while open (v-if) never sees isOpen turn false
    if (previouslyFocused) previouslyFocused.focus?.()
    previouslyFocused = null
    document.removeEventListener('keydown', onKeydown)
  })
}
