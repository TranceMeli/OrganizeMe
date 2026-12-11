import { defineAsyncComponent } from 'vue'
import PageSkeleton from '@/components/PageSkeleton.vue'
import PageLoadError from '@/components/PageLoadError.vue'

/**
 * Wraps a dynamic import so a tool's page is downloaded only when the tool is opened. This keeps
 * Monaco and the other large libraries out of the first page.
 * `quiet` leaves out the loading skeleton, for the right page, so both pages do not show one.
 */
export function lazyPage(loader, { quiet = false } = {}) {
  return defineAsyncComponent({
    loader,
    loadingComponent: quiet ? undefined : PageSkeleton,
    errorComponent: PageLoadError,
    // A short delay avoids a flash of the skeleton when the file is already cached
    delay: 150,
    timeout: 30_000
  })
}
