import { ConnectEvent } from '../models/index.js';
import { cityKey } from '../utils/text.js';
import { formatWhen } from '../utils/time.js';
import { ACTIVE } from './attendance.js';
import { notify } from './notify.js';

// Event functions that several controllers share.

export function toLocationDoc(loc) {
  return {
    placeName: loc.placeName,
    address: loc.address,
    city: loc.city,
    cityKey: cityKey(loc.city),
    countryCode: loc.countryCode,
    point: { type: 'Point', coordinates: [loc.lng, loc.lat] },
  };
}

/** Everyone affected by a change, except the person who made it. */
const audience = (event, actorId) =>
  [...(event.participants || []), ...(event.waitlist || [])].map(String).filter((id) => id !== String(actorId));

/** Tell participants (and the waiting list) that time or place changed. */
export async function notifyChanged(updated, actorId, { timeChanged, placeChanged }) {
  if (!timeChanged && !placeChanged) return;
  const what = timeChanged && placeChanged ? 'Zeit und Ort wurden' : timeChanged ? 'Die Zeit wurde' : 'Der Ort wurde';
  await notify({
    users: audience(updated, actorId),
    type: 'changed',
    title: `Geändert: ${updated.title}`,
    body: `${what} geändert. Jetzt: ${formatWhen(updated.startAt, updated.timezone)} · ${updated.location?.placeName || ''}`,
    link: `/events/${updated._id}`,
    event: updated,
    group: updated.group || undefined,
    important: true,
  });
}

/** Cancel an active event and tell everyone affected. Returns the updated event or null. */
export async function cancelWithNotice(event, reason, actorId) {
  const now = new Date();
  const updated = await ConnectEvent.findOneAndUpdate(
    { _id: event._id, status: { $in: ACTIVE }, endAt: { $gte: now } },
    {
      $set: {
        status: 'cancelled',
        cancelledAt: now,
        cancelledReason: reason,
        ...(event.group && { decision: 'off', decidedAt: now }),
      },
    },
    { returnDocument: 'after' }
  ).lean();
  if (!updated) return null;
  await notify({
    users: audience(updated, actorId),
    type: event.group ? 'decision_off' : 'cancelled',
    title: event.group ? `${updated.title} fällt aus` : `Abgesagt: ${updated.title}`,
    body: `${formatWhen(updated.startAt, updated.timezone)}.${reason ? ` Grund: ${reason}` : ''}`,
    link: `/events/${updated._id}`,
    event: updated,
    group: updated.group || undefined,
    important: true,
  });
  return updated;
}
