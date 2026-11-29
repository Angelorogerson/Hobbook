import type { MutableRefObject } from 'react'
import { Minus, Plus } from 'lucide-react'
import { DEADLINES, type FormState } from './formLogic'
import type { FieldKit, SetField } from './fields'

interface Props {
  form: FormState
  set: SetField
  /** Set once the organizer typed a minimum: from then on it no longer follows the maximum. */
  minTouched: MutableRefObject<boolean>
  kit: FieldKit
}

/** Maximum with a stepper; for a Stammspiel also the minimum and the answer deadline. */
export default function CapacityFields({ form, set, minTouched, kit }: Props) {
  const { fieldProps, err } = kit
  const max = Number(form.maxParticipants)
  const stepMax = (delta: number) => set('maxParticipants', String(Math.min(100, Math.max(2, (Number.isInteger(max) ? max : 10) + delta))))
  return (
    <>
      <div className="field">
        <label htmlFor="ev-max">Maximale Teilnehmende *</label>
        <div className="stepper">
          <button type="button" className="btn btn-secondary btn-icon" aria-label="Eine Person weniger" onClick={() => stepMax(-1)} disabled={max <= 2}>
            <Minus size={18} aria-hidden="true" />
          </button>
          <input
            id="ev-max"
            type="number"
            inputMode="numeric"
            min={2}
            max={100}
            className="input"
            value={form.maxParticipants}
            onChange={(e) => set('maxParticipants', e.target.value)}
            {...fieldProps('maxParticipants')}
          />
          <button type="button" className="btn btn-secondary btn-icon" aria-label="Eine Person mehr" onClick={() => stepMax(1)} disabled={max >= 100}>
            <Plus size={18} aria-hidden="true" />
          </button>
        </div>
        <span className="hint">Inklusive dir.{form.weekly ? ' Wer danach zusagt, kommt auf die Warteliste und rückt automatisch nach.' : ''}</span>
        {err('maxParticipants')}
      </div>

      {form.weekly && (
        <div className="field-row">
          <div className="field">
            <label htmlFor="ev-min">Findet statt ab *</label>
            <input
              id="ev-min"
              type="number"
              inputMode="numeric"
              min={2}
              max={100}
              className="input"
              value={form.minPlayers}
              onChange={(e) => {
                minTouched.current = true
                set('minPlayers', e.target.value)
              }}
              {...fieldProps('minPlayers')}
            />
            <span className="hint">Zusagen. Darunter fällt der Termin automatisch aus.</span>
            {err('minPlayers')}
          </div>
          <div className="field">
            <label htmlFor="ev-deadline">Antworten bis</label>
            <select id="ev-deadline" className="select" value={form.deadlineHours} onChange={(e) => set('deadlineHours', e.target.value)}>
              {DEADLINES.map((h) => (
                <option key={h} value={String(h)}>
                  {h === 1 ? '1 Stunde' : `${h} Stunden`} vorher
                </option>
              ))}
            </select>
            <span className="hint">Dann entscheidet Hobbook und sagt allen Bescheid.</span>
          </div>
        </div>
      )}
    </>
  )
}
