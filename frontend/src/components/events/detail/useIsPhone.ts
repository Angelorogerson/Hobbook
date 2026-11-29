import { useEffect, useState } from 'react'

/** Same breakpoint as the event page CSS (single column, sticky join bar). */
export const PHONE_QUERY = '(max-width: 860px)'

/** True at phone widths; follows resizes. Without matchMedia (tests) it is the desktop layout. */
export function useIsPhone() {
  const [phone, setPhone] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(PHONE_QUERY)?.matches)
  useEffect(() => {
    const mq = window.matchMedia?.(PHONE_QUERY)
    if (!mq) return
    const onChange = () => setPhone(mq.matches)
    onChange()
    mq.addEventListener?.('change', onChange)
    return () => mq.removeEventListener?.('change', onChange)
  }, [])
  return phone
}
