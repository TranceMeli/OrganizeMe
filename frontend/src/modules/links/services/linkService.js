import { resource } from '@/utils/api'

const links = resource('links')

export const getLinks = links.list
export const createLink = links.create
export const updateLink = links.update
export const deleteLink = links.remove
