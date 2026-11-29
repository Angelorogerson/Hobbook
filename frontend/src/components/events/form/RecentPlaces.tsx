import { MapPin } from 'lucide-react'
import type { RecentPlace } from '@/api/placesApi'
import type { PickedLocation } from '@/components/map/LocationPicker'
import { samePlace } from './formLogic'

/** "Zuletzt genutzt:": places used before, one tap instead of a new search. */
export default function RecentPlaces({ places, current, onPick }: { places: RecentPlace[]; current: PickedLocation; onPick: (p: RecentPlace) => void }) {
  if (!places.length) return null
  return (
    <div className="recent-places" role="group" aria-labelledby="recent-places-label">
      <span id="recent-places-label" className="recent-places-label">
        Zuletzt genutzt:
      </span>
      {places.map((p) => (
        <button
          key={`${p.placeName}|${p.lat}|${p.lng}`}
          type="button"
          className="chip"
          aria-pressed={samePlace(current, p)}
          title={[p.address, p.city].filter(Boolean).join(', ')}
          onClick={() => onPick(p)}
        >
          <MapPin size={14} aria-hidden="true" />
          <span>{p.placeName}</span>
        </button>
      ))}
    </div>
  )
}
