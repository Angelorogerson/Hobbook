import { Group } from '../models/index.js';
import { findGroup, serializeGroup } from '../services/groupView.js';
import { isHost } from '../services/stammspiel.js';

// Answers the group controllers share.

export const notFound = (res) => res.status(404).json({ message: 'Stammspiel nicht gefunden' });

export const reply = async (res, req, groupId, extra = {}) => {
  const { group } = await findGroup(String(groupId));
  return res.json({ group: await serializeGroup(group, req.user), ...extra });
};

export async function loadForHost(req, res) {
  const group = await Group.findById(req.params.id).lean();
  if (!group) {
    notFound(res);
    return null;
  }
  if (!isHost(group, req.user)) {
    res.status(403).json({ message: 'Nur Organisator:innen dieses Stammspiels können das' });
    return null;
  }
  return group;
}
