import DOMPurify from 'dompurify'

/**
 * Makes the text of a note safe to show as HTML. Formatting stays (bold, lists, headings, links,
 * images, tables); scripts, event handlers such as onerror, and javascript: links are removed.
 */
export function safeHtml(html) {
  return DOMPurify.sanitize(html ?? '', { USE_PROFILES: { html: true } })
}
