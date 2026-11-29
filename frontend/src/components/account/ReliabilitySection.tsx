import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ShieldCheck } from 'lucide-react'
import { getProfile, type PublicProfile } from '@/api/loopApi'
import { ReliabilityFacts } from '@/pages/main/PublicProfilePage'

/** Profile: your own reliability facts, as others see them. Hidden until there is something to show. */
export default function ReliabilitySection({ userId }: { userId: string }) {
  const [me, setMe] = useState<PublicProfile | null>(null)

  useEffect(() => {
    getProfile(userId)
      .then(setMe)
      .catch(() => {})
  }, [userId])

  if (!me?.reliability) return null
  return (
    <section className="card profile-section">
      <h2>
        <ShieldCheck size={18} aria-hidden="true" /> Deine Verlässlichkeit
      </h2>
      <ReliabilityFacts r={me.reliability} self />
      <p className="hint">
        So sehen andere dich: <Link to={`/leute/${userId}`}>dein öffentliches Profil</Link>.
      </p>
    </section>
  )
}
