import { resource } from '@/utils/api'

const events = resource('events')

export const getEvents = events.list
export const createEvent = events.create
export const updateEvent = events.update
export const deleteEvent = events.remove
