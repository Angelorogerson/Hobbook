import { describe, it, expect } from 'vitest'
import { makeEvent } from '@/test/fixtures'
import type { Group } from '@/api/groupApi'
import type { SportEvent } from '@/api/eventApi'
import { deriveHome, isUpcoming } from './useHomeData'

const H = 3600 * 1000
const now = new Date()
const at = (hours: number) => new Date(now.getTime() + hours * H).toISOString()
const series = { _id: 'g1', name: 'Mittwochskick', memberCount: 6, isMember: true }

function group(over: Partial<Group> & { upcoming?: SportEvent | null }): Group {
  return {
    _id: 'g1',
    name: 'Mittwochskick',
    sport: 'football',
    location: { placeName: 'Park', address: '', city: 'Berlin', lat: 52.5, lng: 13.4 },
    memberCount: 6,
    ...over,
  } as Group
}

describe('deriveHome', () => {
  it('lists a game once, even when it comes from my events and from the Stammspiel', () => {
    const game = makeEvent({ _id: 'x', series, myAnswer: 'in', startAt: at(5), endAt: at(7) })
    const { agenda } = deriveHome({ created: [], joined: [game], saved: [] }, [group({ upcoming: { ...game, counts: { in: 5, out: 0, waiting: 0, noAnswer: 1 } } })], now)
    expect(agenda.map((e) => e._id)).toEqual(['x'])
    // The group's copy (with counts) wins
    expect(agenda[0].counts?.in).toBe(5)
  })

  it('treats "open" events that are already over as past', () => {
    const over = makeEvent({ _id: 'old', joined: true, startAt: at(-5), endAt: at(-3) })
    const running = makeEvent({ _id: 'now', joined: true, startAt: at(-1), endAt: at(1) })
    expect(isUpcoming(over, now)).toBe(false)
    const { agenda, next } = deriveHome({ created: [], joined: [over, running], saved: [] }, [], now)
    expect(agenda.map((e) => e._id)).toEqual(['now'])
    expect(next?._id).toBe('now')
  })

  it('puts unanswered Stammspiel games in "Jetzt dran", not in the schedule; a "no" goes nowhere', () => {
    const ask = makeEvent({ _id: 'ask', series, myAnswer: null, deadlineAt: at(20), startAt: at(24), endAt: at(26) })
    const late = makeEvent({ _id: 'late', series: { ...series, _id: 'g2' }, myAnswer: null, deadlineAt: at(-1), startAt: at(2), endAt: at(4) })
    const no = makeEvent({ _id: 'no', series: { ...series, _id: 'g3' }, myAnswer: 'out', startAt: at(30), endAt: at(32) })
    const res = deriveHome(
      { created: [], joined: [], saved: [] },
      [group({ upcoming: ask }), group({ _id: 'g2', upcoming: late }), group({ _id: 'g3', upcoming: no })],
      now
    )
    expect(res.toAnswer.map((e) => e._id)).toEqual(['ask'])
    expect(res.agenda).toEqual([])
    expect(res.next).toBeNull()
  })

  it('shows a moved-up spot as pending and picks the next game after it', () => {
    const pending = makeEvent({ _id: 'p', joined: true, myPendingPromotion: { confirmBy: at(1) }, startAt: at(3), endAt: at(5) })
    const mine = makeEvent({ _id: 'm', isOrganizer: true, startAt: at(10), endAt: at(12) })
    const res = deriveHome({ created: [mine], joined: [pending], saved: [] }, [], now)
    expect(res.pending.map((e) => e._id)).toEqual(['p'])
    expect(res.next?._id).toBe('m')
    expect(res.agenda.map((e) => e._id)).toEqual(['p', 'm'])
  })

  it('knows when a Stammspiel without an open game opens, and hides saved events already in the schedule', () => {
    const joined = makeEvent({ _id: 'j', joined: true })
    const savedOther = makeEvent({ _id: 's', saved: true, startAt: at(48), endAt: at(50) })
    const res = deriveHome(
      { created: [], joined: [joined], saved: [{ ...joined, saved: true }, savedOther] },
      [group({ upcoming: null, nextPlanned: { startAt: at(72), opensAt: at(24) } })],
      now
    )
    expect(res.planned).toHaveLength(1)
    expect(res.planned[0].opensAt).toBe(at(24))
    expect(res.saved.map((e) => e._id)).toEqual(['s'])
  })
})
