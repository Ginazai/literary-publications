import { useEffect, useState, useSyncExternalStore } from 'react'
import { getSite, isWaking, Site, subscribeWaking } from './writefreely'

const EMPTY: Site = { name: '', description: '' }
/** The site name and description from WriteFreely; empty strings until loaded (or if it cannot be reached). */
export function useSite(): Site {
  const [site, setSite] = useState(EMPTY)
  useEffect(() => { getSite().then(setSite) }, [])
  return site
}

/** True while the backend is still waking up from sleep. */
export const useWaking = () => useSyncExternalStore(subscribeWaking, isWaking)
