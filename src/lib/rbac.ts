import { TeamMember } from '@/types';

export type Permission =
  | 'project:create'
  | 'project:delete'
  | 'project:pause'
  | 'incident:resolve'
  | 'incident:acknowledge'
  | 'alert:manage'
  | 'team:invite'
  | 'team:remove'
  | 'settings:prune'
  | 'settings:save';

const ROLE_PERMISSIONS: Record<TeamMember['role'], Permission[]> = {
  Owner: [
    'project:create',
    'project:delete',
    'project:pause',
    'incident:resolve',
    'incident:acknowledge',
    'alert:manage',
    'team:invite',
    'team:remove',
    'settings:prune',
    'settings:save',
  ],
  Admin: [
    'project:create',
    'project:delete',
    'project:pause',
    'incident:resolve',
    'incident:acknowledge',
    'alert:manage',
    'team:invite',
    'settings:prune',
    'settings:save',
  ],
  Developer: [
    'project:create',
    'project:pause',
    'incident:acknowledge',
  ],
  Responder: [
    'incident:resolve',
    'incident:acknowledge',
    'alert:manage',
  ],
  Viewer: [
    // Read-only: no destructive or mutation permissions
  ],
};

export function hasPermission(role: TeamMember['role'], permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function getRoleDescription(role: TeamMember['role']): string {
  switch (role) {
    case 'Owner':
      return 'Complete unrestricted administrative control across all workspaces and infrastructure.';
    case 'Admin':
      return 'Fleet management, team invitations, retention pruning, and project creation.';
    case 'Developer':
      return 'App integration, trace analysis, and project configuration.';
    case 'Responder':
      return 'Incident triage, alert escalation, and on-call mitigation actions.';
    case 'Viewer':
      return 'Read-only visibility into operational metrics and logs. Mutation actions restricted.';
  }
}
