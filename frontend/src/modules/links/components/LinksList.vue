<script setup>
import { nextTick, watch } from 'vue'
import { useLinkStore } from '../stores/linkStore'
import { safeHref } from '@/utils/url'

const store = useLinkStore()

// A link found by the search scrolls into view and takes the focus
watch(() => store.highlightId, async (id) => {
  if (!id) return
  await nextTick()
  const row = document.querySelector(`[data-link="${id}"]`)
  row?.scrollIntoView({ block: 'nearest' })
  row?.querySelector('a, .link-text')?.focus()
}, { immediate: true })

const hostOf = (href) => { try { return new URL(href).host } catch { return '' } }
</script>

<template>
  <div class="collections">
    <p v-if="!store.links.length" class="empty">No links yet. Save one on the left page.</p>

    <section v-for="(group, i) in store.groups" :key="group.name" class="group" :aria-labelledby="`group-${i}`">
      <h3 :id="`group-${i}`" class="group-name">{{ group.label }} <span class="group-count">{{ group.links.length }}</span></h3>
      <ul class="rows">
        <li v-for="link in group.links" :key="link.id" class="row" :class="{ found: link.id === store.highlightId }" :data-link="link.id">
          <div class="text">
            <!-- Only a checked http or https address becomes a link, anything else is shown as plain text -->
            <a v-if="safeHref(link.url)" class="link-a" :href="safeHref(link.url)" target="_blank" rel="noopener noreferrer"
               :aria-label="`${link.title}, opens in a new tab`">{{ link.title }}</a>
            <span v-else class="link-text" tabindex="-1">{{ link.title }}</span>
            <span class="host">{{ safeHref(link.url) ? hostOf(link.url) : 'Not a web address' }}</span>
            <span v-if="link.note" class="note">{{ link.note }}</span>
          </div>
          <button class="del-btn" :aria-label="`Delete ${link.title}`" title="Delete" @click="store.deleteLink(link.id)">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor"
                 stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-12M9 7V4h6v3" />
            </svg>
          </button>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.collections { display: flex; flex-direction: column; gap: 18px; overflow-y: auto; }
.group-name {
  display: flex; align-items: baseline; gap: 8px; margin: 0 0 6px;
  font-size: var(--fs-cap); font-weight: bold; color: var(--muted);
  text-transform: uppercase; letter-spacing: 1px;
}
.group-count { font-weight: normal; letter-spacing: 0; }
.rows { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
.row {
  display: flex; align-items: center; gap: 8px; padding: 8px 10px;
  background: var(--white); border: 1px solid var(--gray-border); border-radius: var(--radius-sm);
}
.row.found { border-color: var(--blue); box-shadow: inset 0 0 0 1px var(--blue); }
.text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.link-a, .link-text {
  color: var(--blue); font-weight: bold; text-decoration: underline;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.link-text { color: var(--text); text-decoration: none; }
.link-a:hover { color: var(--blue-dark); }
.link-a:focus-visible { outline: 2px solid var(--blue); outline-offset: 2px; border-radius: 2px; }
.host { font-size: var(--fs-cap); color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.note { font-size: var(--fs-sm); color: var(--text); overflow-wrap: anywhere; }
.del-btn {
  display: flex; align-items: center; justify-content: center; width: 2rem; height: 2rem; flex: none;
  background: transparent; border: none; cursor: pointer; color: var(--muted); border-radius: 6px; opacity: 0;
}
.del-btn:hover { color: var(--text); background: var(--gray-card); }
.del-btn:focus-visible { opacity: 1; outline: 2px solid var(--blue); }
.row:hover .del-btn, .row:focus-within .del-btn { opacity: 1; }
.empty { font-size: var(--fs-sm); color: var(--muted); }
</style>
