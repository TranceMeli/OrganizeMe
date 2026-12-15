<script setup>
// The front cover. It lies over the closed book; a click, Enter or Space opens the book again.
defineProps({ title: { type: String, default: 'OrganizeMe' } })
const emit = defineEmits(['open'])
</script>

<template>
  <button type="button" class="front-cover" aria-label="OrganizeMe, open the book" title="Open the book" @click="emit('open')">
    <span class="front-title">{{ title.toUpperCase() }}</span>
  </button>
</template>

<style scoped>
/* The rough surface is made of noise that the browser draws itself: no picture to load */
.front-cover {
  --grain: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='220' height='220'><filter id='n' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='3' seed='7' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1.1 -0.25'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>");
  /* A closed book is one cover, not two pages: half the width of the open book, in the middle */
  position: absolute;
  top: 0;
  bottom: 0;
  left: 25%;
  width: 50%;
  z-index: 20;
  visibility: visible; /* the rest of the closed book is hidden */
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 1px solid var(--cover-edge);
  border-radius: 14px;
  color: var(--on-cover);
  cursor: pointer;
  background-color: var(--cover);
  background-image: var(--grain), radial-gradient(ellipse at 30% 25%, rgb(255 255 255 / 0.07), transparent 60%);
  background-blend-mode: multiply, normal;
  box-shadow: 0 10px 24px rgb(0 0 0 / 0.22), inset 0 0 40px rgb(0 0 0 / 0.25);
  transform-origin: left center;
}

/* On a narrow screen the book is one page wide already */
:global(.layout.narrow) .front-cover { left: 0; width: 100%; }

/* Stitching, like on the open book */
.front-cover::before {
  content: '';
  position: absolute;
  inset: 6px;
  border: 1.5px dashed var(--stitch);
  border-radius: 10px;
  opacity: 0.75;
  pointer-events: none;
}

.front-cover:focus-visible { outline: 3px solid var(--stitch); outline-offset: 3px; }

.front-title {
  font-family: var(--font-hand);
  font-weight: 600;
  font-size: clamp(1.1rem, 3.2vw, 2.8rem);
  letter-spacing: 0.18em;
  box-sizing: border-box;
  max-width: calc(100% - 36px); /* stays inside the stitching */
  text-align: center;
  padding: 0.35em 0.6em 0.35em calc(0.6em + 0.18em); /* the last letter's gap would push the word off centre */
  /* A label plate glued onto the leather: light background, dark text, a gold frame */
  color: var(--text);
  background: var(--white);
  border: 3px solid var(--stitch);
  border-radius: 8px;
  box-shadow: 0 0 0 3px rgb(0 0 0 / 0.35), 0 4px 10px rgb(0 0 0 / 0.35), inset 0 0 0 2px var(--white), inset 0 0 0 3px var(--stitch);
}

/* The cover swings shut from the left, where the binding is */
.cover-enter-active,
.cover-leave-active { transition: transform 0.55s ease, opacity 0.55s ease; }
.cover-enter-from,
.cover-leave-to { transform: perspective(1600px) rotateY(-100deg); opacity: 0; }

@media (prefers-reduced-motion: reduce) {
  .cover-enter-active,
  .cover-leave-active { transition: none; }
}
</style>
