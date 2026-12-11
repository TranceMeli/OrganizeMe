<script setup>
// What a new diary shows before it has any tools: a greeting, starter sets and a card per tool.
// The choice only leaves this page through "Start writing".
import { computed, ref } from 'vue'
import { tools, starterSets } from '@/modules/registry'
import SaveStatus from './SaveStatus.vue'

const emit = defineEmits(['start'])

// Notebook and Todos are what most people start with; ids that do not exist are dropped
const PRESELECTED = ['notebook', 'todo']
const chosen = ref(PRESELECTED.filter(id => tools.some(tool => tool.id === id)))

const hasChosen = computed(() => chosen.value.length > 0)
// Keeps the order of the registry, whatever order the cards were ticked in
const chosenInOrder = computed(() => tools.map(tool => tool.id).filter(id => chosen.value.includes(id)))

const setIsOn = (set) =>
  set.tools.length === chosen.value.length && set.tools.every(id => chosen.value.includes(id))

function toggle(id) {
  chosen.value = chosen.value.includes(id) ? chosen.value.filter(other => other !== id) : [...chosen.value, id]
}

function start() {
  if (hasChosen.value) emit('start', chosenInOrder.value)
}
</script>

<template>
  <div class="spread welcome">
    <section class="pg" aria-labelledby="welcome-title">
      <header class="pg-head">
        <div>
          <h2 id="welcome-title">Welcome</h2>
          <span class="pg-sub">Your new diary</span>
        </div>
        <SaveStatus />
      </header>
      <div class="pg-body welcome-body">
        <p class="welcome-lead">
          This diary only shows what you need. Pick the tools you want in your book, or begin with a set.
          You can change this at any time with the Tools tab, and nothing you write is ever lost by hiding a tool.
        </p>

        <div class="starters" role="group" aria-label="Starter sets">
          <button
            v-for="set in starterSets"
            :key="set.id"
            type="button"
            class="starter"
            :class="{ on: setIsOn(set) }"
            :aria-pressed="setIsOn(set)"
            @click="chosen = [...set.tools]"
          >
            <span class="starter-name">{{ set.label }}</span>
            <span class="starter-note">{{ set.note }}</span>
          </button>
        </div>

        <button type="button" class="btn-start" :disabled="!hasChosen" aria-describedby="welcome-hint" @click="start">
          Start writing
        </button>
        <p id="welcome-hint" class="welcome-hint">
          {{ hasChosen ? 'Saved in your diary database.' : 'Choose at least one tool to begin.' }}
        </p>
      </div>
    </section>

    <section class="pg right" aria-labelledby="welcome-tools">
      <header class="pg-head">
        <h2 id="welcome-tools">Tools</h2>
        <span class="pg-sub">{{ chosen.length }} chosen</span>
      </header>
      <div class="pg-body">
        <ul class="cards">
          <li v-for="tool in tools" :key="tool.id">
            <label class="tool-card" :class="{ on: chosen.includes(tool.id) }" :style="{ '--card': `var(--tool-${tool.id})` }">
              <input type="checkbox" :checked="chosen.includes(tool.id)" @change="toggle(tool.id)" />
              <span class="tool-card-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor"
                     stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path :d="tool.icon" /></svg>
              </span>
              <span class="tool-card-text">
                <span class="tool-card-name">{{ tool.label }}</span>
                <span class="tool-card-desc">{{ tool.description }}</span>
              </span>
              <svg class="tool-card-check" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
                   stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M5 12l5 5 9-10" />
              </svg>
            </label>
          </li>
        </ul>
      </div>
    </section>
  </div>
</template>

<style scoped>
.welcome-body { display: flex; flex-direction: column; gap: 16px; }
/* The book gives every child of a page body the rest of the height (for editors). These are
   normal blocks, so they keep their own height instead of shrinking over each other. */
.pg-body.welcome-body > :not(.skeleton):not(.empty-state) { flex: none; min-height: auto; }
.pg-body.welcome-body > .btn-start { height: var(--control-h); }
.cards > li { flex: none; }

/* On a narrow screen both pages stack and the whole spread scrolls */
.layout.narrow .welcome { overflow-y: auto; grid-auto-rows: max-content; }
.layout.narrow .welcome .pg { overflow: visible; }
.welcome-lead { font-size: var(--fs-body); line-height: 1.55; color: var(--text); }

.starters { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 8px; }
.starter {
  display: flex; flex-direction: column; align-items: flex-start; gap: 2px;
  padding: 8px 10px; text-align: left; cursor: pointer;
  background: transparent; color: var(--text);
  border: 1px solid var(--field-border); border-radius: 8px; font-family: var(--font);
}
.starter:hover { background: var(--gray-card); }
.starter.on { border-color: var(--tool); box-shadow: inset 0 0 0 1px var(--tool); }
.starter-name { font-size: var(--fs-sm); font-weight: 700; }
.starter-note { font-size: var(--fs-cap); color: var(--muted); }

.btn-start {
  align-self: flex-start; height: var(--control-h); padding: 0 24px; cursor: pointer;
  background: var(--tool); color: var(--on-accent);
  border: 1px solid transparent; border-radius: 8px;
  font-family: var(--font); font-size: var(--fs-body); font-weight: 700;
}
.btn-start:hover:not(:disabled) { filter: brightness(1.08); }
.btn-start:disabled { background: var(--gray-border); color: var(--muted); cursor: not-allowed; }
.welcome-hint { font-size: var(--fs-cap); color: var(--muted); margin-top: -8px; }

.pg-body > .cards { flex: none; }
.cards { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
.tool-card {
  position: relative; display: flex; align-items: center; gap: 12px; padding: 12px 14px; cursor: pointer;
  background: var(--white); border: 1px solid var(--field-border); border-radius: 10px;
}
.tool-card:hover { background: var(--gray-card); }
.tool-card.on { border-color: var(--card); box-shadow: inset 0 0 0 1px var(--card); }
.tool-card input { position: absolute; opacity: 0; inset: 0; width: 100%; height: 100%; margin: 0; cursor: pointer; z-index: 1; }
.tool-card-icon {
  flex-shrink: 0; width: 38px; height: 38px; display: grid; place-items: center;
  border-radius: 9px; background: var(--card); color: var(--on-accent);
}
.tool-card-text { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.tool-card-name { font-size: var(--fs-body); font-weight: 700; color: var(--text); }
.tool-card-desc { font-size: var(--fs-cap); color: var(--muted); }
.tool-card-check { color: var(--card); opacity: 0; }
.tool-card.on .tool-card-check { opacity: 1; }
.tool-card:has(input:focus-visible), .starter:focus-visible, .btn-start:focus-visible {
  outline: 2px solid var(--tool); outline-offset: 2px;
}
</style>
