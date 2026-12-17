<script setup>
import { computed, ref } from 'vue'
import { useLinkStore } from '../stores/linkStore'
import { checkAddress } from '@/utils/url'

const store = useLinkStore()

const url = ref('')
const title = ref('')
const collection = ref('')
const note = ref('')
const urlInput = ref(null)
const failed = ref('')

const address = computed(() => checkAddress(url.value))
// The check shows while typing, but not as an error before anything is typed
const message = computed(() => {
  if (failed.value) return { ok: false, text: failed.value }
  if (address.value.empty) return null
  return address.value.ok
    ? { ok: true, text: `Address is fine: ${address.value.host}` }
    : { ok: false, text: address.value.problem }
})

// A double click on Save link must not save the same link twice while the first is being saved
let saving = false
async function add() {
  if (saving) return
  if (!address.value.ok) {
    failed.value = address.value.problem
    urlInput.value?.focus()
    return
  }
  failed.value = ''
  saving = true
  try {
    await store.createLink({ url: url.value, title: title.value, note: note.value, collection: collection.value })
  } catch {
    failed.value = 'Could not save. Check that the server is running and try again.'
    return
  } finally {
    saving = false
  }
  url.value = title.value = note.value = ''
  // The collection stays, so several links can go into the same one
  urlInput.value?.focus()
}
</script>

<template>
  <form class="links-form" novalidate @submit.prevent="add">
    <label class="field">
      <span>Address</span>
      <input
        ref="urlInput"
        v-model="url"
        class="link-url"
        inputmode="url"
        autocomplete="off"
        spellcheck="false"
        placeholder="https://example.org"
        maxlength="2000"
        :aria-invalid="!!message && !message.ok"
        aria-describedby="link-check"
        @input="failed = ''"
      />
    </label>
    <p id="link-check" class="check" :class="{ ok: message?.ok, bad: message && !message.ok }" role="status">
      <template v-if="message">{{ message.text }}</template>
    </p>

    <label class="field">
      <span>Title, optional</span>
      <input v-model="title" class="link-title" maxlength="200" autocomplete="off" />
    </label>
    <label class="field">
      <span>Collection, optional</span>
      <input v-model="collection" class="link-collection" list="link-collections" maxlength="60" autocomplete="off" />
      <datalist id="link-collections">
        <option v-for="name in store.collections" :key="name" :value="name"></option>
      </datalist>
    </label>
    <label class="field">
      <span>Note, optional</span>
      <textarea v-model="note" class="link-note" rows="3" maxlength="5000"></textarea>
    </label>

    <div class="actions"><button class="add-btn" type="submit">Save link</button></div>
  </form>
</template>

<style scoped>
.links-form { display: flex; flex-direction: column; gap: 6px; overflow-y: auto; }
.field { display: flex; flex-direction: column; gap: 3px; font-size: var(--fs-sm); color: var(--muted); }
.field input, .field textarea {
  padding: 8px 12px;
  background: var(--white);
  color: var(--text);
  border: 1px solid var(--field-border);
  border-radius: var(--radius-btn);
  font-family: var(--font);
  font-size: var(--fs-body);
  min-width: 0;
}
.field input::placeholder { color: var(--muted); }
.field input:focus-visible, .field textarea:focus-visible { outline: 2px solid var(--blue); outline-offset: 1px; }
.check { margin: 0 0 6px; min-height: 1.3em; font-size: var(--fs-sm); color: var(--muted); }
.check.ok { color: var(--success); }
.check.bad { color: var(--danger); }
.actions { display: flex; justify-content: flex-end; margin-top: 4px; }
.add-btn {
  padding: 8px 18px;
  background: var(--blue);
  color: var(--on-accent);
  border: none;
  border-radius: var(--radius-btn);
  font-family: var(--font);
  font-size: var(--fs-body);
  font-weight: bold;
  cursor: pointer;
}
.add-btn:hover { background: var(--blue-dark); }
</style>
