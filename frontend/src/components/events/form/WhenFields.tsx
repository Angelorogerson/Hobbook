import type { Dispatch, SetStateAction } from 'react'
import { Repeat } from 'lucide-react'
import { WEEKDAYS, WEEKDAYS_SHORT } from '@/api/groupApi'
import { browserTimeZone } from '@/utils/format'
import { DURATIONS, addMinutes, dayChoices, dayInput, isoWeekdayOf, minutesBetween, type FormState } from './formLogic'
import type { FieldKit, SetField } from './fields'

interface Props {
  form: FormState
  setForm: Dispatch<SetStateAction<FormState>>
  set: SetField
  clearError: (...keys: string[]) => void
  /** Editing: the event/Stammspiel kind cannot change, so no weekly switch. */
  isEdit: boolean
  kit: FieldKit
}

/** Step 1, the "when" part: weekly switch, weekday or date, start/end and duration shortcuts. */
export default function WhenFields({ form, setForm, set, clearError, isEdit, kit }: Props) {
  const { fieldProps, err } = kit
  const duration = minutesBetween(form.startTime, form.endTime)
  return (
    <>
      {!isEdit && (
        <label className={`weekly-toggle${form.weekly ? ' is-on' : ''}`}>
          <input
            type="checkbox"
            role="switch"
            checked={form.weekly}
            onChange={(e) => {
              const weekly = e.target.checked
              setForm((f) => ({ ...f, weekly, weekday: isoWeekdayOf(f.date) }))
              clearError('startAt', 'weekday')
            }}
          />
          <Repeat size={20} aria-hidden="true" />
          <span>
            <strong>Jede Woche wiederholen</strong>
            <span className="hint">Als Stammspiel: Hobbook fragt jede Woche alle, wer dabei ist, und sagt Bescheid, ob es stattfindet.</span>
          </span>
        </label>
      )}

      {form.weekly ? (
        <fieldset className="field" aria-describedby={fieldProps('weekday')['aria-describedby']}>
          <legend className="label">Wochentag *</legend>
          <div className="chip-row weekday-row">
            {[1, 2, 3, 4, 5, 6, 7].map((d) => (
              <button
                key={d}
                id={`ev-weekday-${d}`}
                type="button"
                className="chip"
                aria-pressed={form.weekday === d}
                // Starts with the visible text (label in name), then the full day.
                aria-label={`${WEEKDAYS_SHORT[d]}, ${WEEKDAYS[d]}`}
                onClick={() => set('weekday', d)}
              >
                {WEEKDAYS_SHORT[d]}
              </button>
            ))}
          </div>
          {err('weekday')}
        </fieldset>
      ) : (
        <div className="field">
          <label htmlFor="ev-date">Datum *</label>
          <div className="chip-row" role="group" aria-label="Tag wählen">
            {dayChoices().map((d) => (
              <button key={d.value} type="button" className="chip" aria-pressed={form.date === d.value} onClick={() => set('date', d.value)}>
                {d.label}
              </button>
            ))}
          </div>
          <input
            id="ev-date"
            type="date"
            className="input"
            value={form.date}
            min={dayInput(0)}
            onChange={(e) => {
              set('date', e.target.value)
              clearError('startAt')
            }}
            {...fieldProps('startAt')}
          />
        </div>
      )}

      <div className="field-row">
        <div className="field">
          <label htmlFor="ev-start">Beginn *</label>
          <input
            id="ev-start"
            type="time"
            className="input"
            value={form.startTime}
            onChange={(e) => {
              // Moving the start keeps the chosen duration.
              const next = e.target.value
              setForm((f) => ({ ...f, startTime: next, endTime: duration ? addMinutes(next, duration) : f.endTime }))
              clearError('startAt', 'endAt')
            }}
            {...fieldProps('startAt')}
          />
        </div>
        <div className="field">
          <label htmlFor="ev-end">Ende *</label>
          <input
            id="ev-end"
            type="time"
            className="input"
            value={form.endTime}
            onChange={(e) => {
              set('endTime', e.target.value)
              clearError('endAt')
            }}
            {...fieldProps('endAt')}
          />
        </div>
      </div>
      <div className="chip-row" role="group" aria-label="Dauer wählen">
        {DURATIONS.map((d) => (
          <button
            key={d.minutes}
            type="button"
            className="chip"
            aria-pressed={duration === d.minutes}
            onClick={() => {
              set('endTime', addMinutes(form.startTime, d.minutes))
              clearError('endAt')
            }}
          >
            {d.label}
          </button>
        ))}
      </div>
      {err('startAt')}
      {err('endAt')}
      <p className="hint">
        Zeitzone: {browserTimeZone()}.{' '}
        {form.weekly ? 'Die Uhrzeit bleibt auch bei Sommer- und Winterzeit gleich.' : 'Ein Ende vor dem Beginn zählt als nächster Tag.'}
      </p>
    </>
  )
}
