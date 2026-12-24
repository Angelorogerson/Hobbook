import type { CSSProperties } from 'react'
import { AvatarStack } from '@/components/ui/Avatar'
import SportIcon from '@/components/ui/SportIcon'
import DemoButton from './DemoButton'

/** Hero panel: what a weekly game looks like, and one tap to try it. The picture is only decoration. */
export default function DemoPanel({ className = '', style }: { className?: string; style?: CSSProperties }) {
  return (
    <aside className={`demo-panel ${className}`} style={style} aria-label="Demo ausprobieren">
      <div className="demo-sample" aria-hidden="true">
        <p className="demo-sample-head">
          <SportIcon sport="basketball" size={18} /> Basketball am Uni-Platz <span className="badge badge-neutral">Beispiel</span>
        </p>
        <p className="demo-sample-when">Jeden Samstag, 19:00 Uhr</p>
        <span className="demo-sample-track">
          <span />
        </span>
        <p className="demo-sample-count">
          <span>
            <strong>4</strong> dabei · ab 6 findet's statt
          </span>
          <AvatarStack names={['Amira H.', 'Emre Y.', 'Jonas K.', 'Sofia M.']} total={4} />
        </p>
      </div>
      <p className="demo-panel-text">
        <strong>Erst mal umschauen?</strong> Teste alles mit Beispieldaten, ohne Anmeldung.
      </p>
      <DemoButton className="btn btn-secondary btn-lg btn-block" to="/" />
    </aside>
  )
}
