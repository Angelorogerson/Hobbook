import express from 'express';
import { createGroup, endGroup, getGroup, getMyGroups, listGroups, remindNow, skipNext, updateGroup } from '../controllers/groupController.js';
import {
  joinGroup,
  leaveGroup,
  muteGroup,
  quickJoin,
  removeMemberHandler,
  setCoHost,
  transferOwnership,
  unblockMember,
} from '../controllers/groupMemberController.js';
import protect from '../middleware/auth.js';
import optionalAuth from '../middleware/optionalAuth.js';
import { requireConfirmed } from '../middleware/confirmed.js';
import { validate, validateObjectId } from '../middleware/validate.js';
import { writeLimiter, authLimiter } from '../middleware/rateLimits.js';
import { quickJoinSchema } from '../validation/authSchemas.js';
import {
  createGroupSchema,
  updateGroupSchema,
  joinGroupSchema,
  muteSchema,
  coHostSchema,
  endGroupSchema,
  transferSchema,
  removeMemberSchema,
  listGroupsQuerySchema,
} from '../validation/groupSchemas.js';

const router = express.Router();

router.post('/', protect, writeLimiter, requireConfirmed, validate(createGroupSchema), createGroup);
router.get('/', optionalAuth, validate(listGroupsQuerySchema, 'query'), listGroups);
router.get('/mine', protect, getMyGroups);
router.get('/:key', optionalAuth, getGroup);
// Join from the invite link with name and email only (creates the account).
router.post('/:key/quick-join', authLimiter, validate(quickJoinSchema), quickJoin);
router.patch('/:id', validateObjectId(), protect, writeLimiter, validate(updateGroupSchema), updateGroup);
router.delete('/:id', validateObjectId(), protect, writeLimiter, validate(endGroupSchema), endGroup);
router.post('/:id/join', validateObjectId(), protect, writeLimiter, requireConfirmed, validate(joinGroupSchema), joinGroup);
router.post('/:id/leave', validateObjectId(), protect, writeLimiter, leaveGroup);
router.post('/:id/mute', validateObjectId(), protect, writeLimiter, validate(muteSchema), muteGroup);
router.post('/:id/skip', validateObjectId(), protect, writeLimiter, skipNext);
router.post('/:id/remind', validateObjectId(), protect, writeLimiter, remindNow);
router.post('/:id/transfer', validateObjectId(), protect, writeLimiter, validate(transferSchema), transferOwnership);
router.post('/:id/members/:userId/remove', validateObjectId(), validateObjectId('userId'), protect, writeLimiter, validate(removeMemberSchema), removeMemberHandler);
router.post('/:id/members/:userId/unblock', validateObjectId(), validateObjectId('userId'), protect, writeLimiter, unblockMember);
router.post('/:id/cohosts', validateObjectId(), protect, writeLimiter, validate(coHostSchema), setCoHost);

export default router;
