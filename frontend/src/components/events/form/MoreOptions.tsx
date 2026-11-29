import type { EventLevel } from '@/api/eventApi'
import { LEVELS } from '@/constants/sports'
import type { FormState } from './formLogic'
import type { FieldKit, SetField } from './fields'

interface Props {
  form: FormState
  set: SetField
  open: boolean
  onOpenChange: (open: boolean) => void
  kit: FieldKit
}

/** "Mehr Optionen": answers and invitation (Stammspiel), level, what to bring, description, visibility. */
export default function MoreOptions({ form, set, open, onOpenChange, kit }: Props) {
  const { fieldProps, err } = kit
  return (
    <details className="form-more" open={open} onToggle={(e) => onOpenChange((e.target as HTMLDetailsElement).open)}>
      <summary>
        {form.weekly ? 'Mehr Optionen (Antworten, Einladung, Niveau, Beschreibung, Sichtbarkeit)' : 'Mehr Optionen (Niveau, Mitbringen, Beschreibung, Sichtbarkeit)'}
      </summary>
      {form.weekly && (
        <>
          <fieldset className="field">
            <legend className="label">Wer ist dabei?</legend>
            <label className="radio-row">
              <input type="radio" name="rsvp" checked={form.rsvpMode === 'ask'} onChange={() => set('rsvpMode', 'ask')} />
              Jede Woche alle fragen (empfohlen, wenn neue Leute dazukommen)
            </label>
            <label className="radio-row">
              <input type="radio" name="rsvp" checked={form.rsvpMode === 'autoIn'} onChange={() => set('rsvpMode', 'autoIn')} />
              Alle sind dabei, außer sie sagen ab (für einen festen Kern)
            </label>
          </fieldset>
          <div className="field">
            <label htmlFor="ev-open">Einladung verschicken</label>
            <select id="ev-open" className="select" value={form.openDaysBefore} onChange={(e) => set('openDaysBefore', e.target.value)}>
              {[2, 3, 4, 5, 6].map((d) => (
                <option key={d} value={String(d)}>
                  {d} Tage vorher
                </option>
              ))}
            </select>
          </div>
        </>
      )}
      <div className="field">
        <label htmlFor="ev-level">Niveau</label>
        <select id="ev-level" className="select" value={form.level} onChange={(e) => set('level', e.target.value as EventLevel)}>
          {LEVELS.map((l) => (
            <option key={l.key} value={l.key}>
              {l.label}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor="ev-bring">Mitbringen</label>
        <input
          id="ev-bring"
          className="input"
          value={form.bring || ''}
          maxLength={200}
          onChange={(e) => set('bring', e.target.value)}
          placeholder="z. B. Hallenschuhe, Wasser"
          {...fieldProps('bring')}
        />
        {err('bring')}
      </div>
      <div className="field">
        <label htmlFor="ev-desc">Beschreibung</label>
        <textarea
          id="ev-desc"
          className="textarea"
          value={form.description}
          maxLength={2000}
          onChange={(e) => set('description', e.target.value)}
          placeholder="Was erwartet die Leute?"
          {...fieldProps('description')}
        />
        <span className="hint">{form.description.length}/2000</span>
        {err('description')}
      </div>
      <fieldset className="field">
        <legend className="label">Sichtbarkeit</legend>
        <label className="radio-row">
          <input type="radio" name="visibility" checked={form.visibility === 'public'} onChange={() => set('visibility', 'public')} />
          Öffentlich (Liste und Karte)
        </label>
        <label className="radio-row">
          <input type="radio" name="visibility" checked={form.visibility === 'unlisted'} onChange={() => set('visibility', 'unlisted')} />
          Nur über den Link
        </label>
      </fieldset>
    </details>
  )
}
