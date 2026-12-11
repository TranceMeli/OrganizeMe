import { api } from '@/utils/api'

/** Returns the saved settings, an empty object for a diary that has none yet. */
export const getSettings = () => api('/settings')

export const saveSettings = (tools) => api('/settings', { method: 'PUT', body: { tools } })
