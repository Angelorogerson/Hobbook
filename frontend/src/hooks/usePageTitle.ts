import { useEffect } from 'react'

const APP = 'Hobbook'

/**
 * Sets the browser tab title, e.g. "Feierabend-Kick · Hobbook". Pass undefined
 * while data is loading: the title stays as it was until there is something to show.
 */
export function usePageTitle(title: string | undefined | null) {
  useEffect(() => {
    if (!title) return
    document.title = `${title} · ${APP}`
  }, [title])
}

export const DEFAULT_TITLE = 'Hobbook – Sport in deiner Nähe'
