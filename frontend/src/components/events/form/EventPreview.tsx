import { Repeat } from 'lucide-react'
import { WEEKDAYS, WEEKDAYS_SHORT } from '@/api/groupApi'
import { levelLabel, sportColor, sportLabel } from '@/constants/sports'
import SportIcon from '@/components/ui/SportIcon'
import { DateTile } from '@/components/ui/DataPieces'
import { browserTimeZone, formatEventDate } from '@/utils/format'
import { computeTimes, type FormState } from './formLogic'

/** Live preview "So sehen es die anderen". Render only once sport, time and place are set. */
export default function EventPreview({ form }: { form: FormState }) {
  const times = computeTimes(form)
  const max = Number(form.maxParticipants)
  return (
    <section className="card preview-card" aria-labelledby="ev-preview" style={{ ['--sport-color' as string]: sportColor(form.sport) }}>
      <h2 id="ev-preview" className="preview-label">
        So sehen es die anderen
      </h2>
      <div className="preview-head">
        {form.weekly ? (
          <span className="weekday-tile" aria-hidden="true">
            <Repeat size={16} />
            {WEEKDAYS_SHORT[form.weekday]}
          </span>
        ) : (
          <DateTile iso={times.startAt!} timeZone={browserTimeZone()} size="lg" />
        )}
        <div>
          <p className="preview-sport">
            <SportIcon sport={form.sport} size={16} /> {sportLabel(form.sport)}
          </p>
          <p className="preview-title">{form.title.trim() || 'Ohne Titel'}</p>
          <p className="preview-meta">
            {form.weekly
              ? `Jeden ${WEEKDAYS[form.weekday]}, ${form.startTime}–${form.endTime} Uhr · ab ${form.minPlayers} Zusagen findet's statt`
              : (() => {
                  const { day, time } = formatEventDate(times.startAt!, times.endAt!, browserTimeZone())
                  return `${day}, ${time}`
                })()}
          </p>
          <p className="preview-meta">
            {form.location.placeName}
            {form.location.city ? `, ${form.location.city}` : ''} · {Number.isInteger(max) ? max : '–'} Plätze · {levelLabel(form.level)} ·{' '}
            {form.visibility === 'public' ? 'öffentlich' : 'nur per Link'}
          </p>
        </div>
      </div>
    </section>
  )
}
