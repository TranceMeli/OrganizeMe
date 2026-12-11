<script setup>
// Shown by a lazily loaded page when its file could not be downloaded, for example after the
// server was updated while the app was open. A reload fetches the new files.
function reload() {
  window.location.reload()
}
</script>

<template>
  <div class="load-failed" role="alert">
    <p>This page could not be loaded.</p>
    <button @click="reload">Reload</button>
  </div>
</template>

<style scoped>
.load-failed {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 10px;
}

button {
  height: var(--control-h);
  padding: 0 18px;
  background: var(--blue);
  color: var(--on-accent);
  border: none;
  border-radius: 8px;
  font-family: var(--font);
  font-size: var(--fs-sm);
  font-weight: 600;
  cursor: pointer;
}
</style>
