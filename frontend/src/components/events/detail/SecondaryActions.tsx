import { CalendarPlus, Flag, Share2 } from 'lucide-react'
import type { SportEvent } from '@/api/eventApi'
import SaveButton from '@/components/events/SaveButton'
import { SwapIcon } from '@/components/ui/SwapIcon'
import { downloadIcs } from '@/utils/format'
import './detail.css'

interface Props {
  event: SportEvent
  onSavedChange: (saved: boolean) => void
  onShare: () => void
  /** The link was just copied (the share icon turns into a check). */
  shared: boolean
  onReport: () => void
}

/** For everyone: Merken, Teilen, In Kalender, Melden in one compact row. */
export default function SecondaryActions({ event, onSavedChange, onShare, shared, onReport }: Props) {
  const isActive = event.status === 'open' || event.status === 'full'
  return (
    <div className="secondary-actions">
      {!event.isOrganizer && <SaveButton event={event} variant="label" onChange={onSavedChange} />}
      <button type="button" className="btn btn-ghost btn-sm" onClick={onShare}>
        <SwapIcon done={shared}>
          <Share2 size={16} />
        </SwapIcon>{' '}
        Teilen
      </button>
      {isActive && (
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => downloadIcs(event)}>
          <CalendarPlus size={16} aria-hidden="true" /> In Kalender
        </button>
      )}
      {!event.isOrganizer && (
        <button type="button" className="btn btn-ghost btn-sm" onClick={onReport}>
          <Flag size={16} aria-hidden="true" /> Melden
        </button>
      )}
    </div>
  )
}
