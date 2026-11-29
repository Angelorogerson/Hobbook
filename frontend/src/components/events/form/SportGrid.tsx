import type { ReactNode } from 'react'
import { SPORTS, sportColor } from '@/constants/sports'
import SportIcon from '@/components/ui/SportIcon'

interface Props {
  value: string
  onChange: (sport: string) => void
  invalid: boolean
  /** Inline error message (id `err-sport`). */
  error: ReactNode
}

/** "Sportart *": one big radio tile per sport. */
export default function SportGrid({ value, onChange, invalid, error }: Props) {
  return (
    <fieldset className="field" aria-describedby={invalid ? 'err-sport' : undefined}>
      <legend className="label">Sportart *</legend>
      <div className="sport-grid">
        {SPORTS.map((s) => (
          <label key={s.key} className={`sport-choice${value === s.key ? ' is-on' : ''}`} style={{ ['--sport-color' as string]: sportColor(s.key) }}>
            <input
              id={`ev-sport-${s.key}`}
              type="radio"
              name="sport"
              className="sr-only"
              checked={value === s.key}
              onChange={() => onChange(s.key)}
              aria-invalid={invalid}
            />
            <SportIcon sport={s.key} size={22} />
            <span>{s.label}</span>
          </label>
        ))}
      </div>
      {error}
    </fieldset>
  )
}
