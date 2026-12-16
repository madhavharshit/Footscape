// The owner is always the user referenced by Community.admin. "host" is
// derived for display and permissions, never written to a membership.
export const membershipRoles = ['member', 'moderator', 'admin'];
export const roleLabels = { host: 'Host', admin: 'Admin', moderator: 'Moderator', member: 'Member' };

export function communityRole(ownerId, userId, role) {
  return ownerId && String(ownerId) === String(userId) ? 'host' : role;
}

export function canManageMember(actor, target) {
  if (actor === 'host') return membershipRoles.includes(target);
  if (actor === 'admin') return target === 'member' || target === 'moderator';
  return actor === 'moderator' && target === 'member';
}

export function assignableRoles(actor, target) {
  if (!canManageMember(actor, target)) return [];
  if (actor === 'host') return membershipRoles;
  return actor === 'admin' ? ['member', 'moderator'] : [];
}

export function canManageFixtures(role) {
  return role === 'admin' || role === 'moderator' || role === 'host';
}
