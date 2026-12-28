import type {
  PortalWorkspaceId,
  PrivilegedWorkspaceId,
  StaffAccessRecord,
  StaffPermission,
} from '../types/domain';

export const PRIVILEGED_WORKSPACES: PrivilegedWorkspaceId[] = [
  'operations',
  'owner',
  'admin',
  'developer',
];

export const ALL_PORTAL_WORKSPACES: Exclude<PortalWorkspaceId, 'onboarding'>[] = [
  'admin',
  'operations',
  'owner',
  'developer',
  'customer',
  'driver',
];

export const WORKSPACE_META: Record<
  PrivilegedWorkspaceId,
  { label: string; description: string }
> = {
  operations: {
    label: 'Operations',
    description: 'Live trips, dispatch queue, driver assignment, support & safety.',
  },
  owner: {
    label: 'Owner',
    description: 'Executive KPIs, GBV vs net revenue, growth analytics & reports.',
  },
  admin: {
    label: 'Admin',
    description: 'Users, KYC approvals, pricing, areas, payouts, refunds & settings.',
  },
  developer: {
    label: 'Developer',
    description: 'System health, masked integration diagnostics & audit events.',
  },
};

export interface StaffPermissionOption {
  id: StaffPermission;
  label: string;
  group: string;
  description: string;
}

export const STAFF_PERMISSION_OPTIONS: StaffPermissionOption[] = [
  {
    id: 'ops_dispatch',
    label: 'Dispatch & Assign Drivers',
    group: 'Operations',
    description: 'View live trips and manually assign verified drivers to bookings.',
  },
  {
    id: 'ops_support',
    label: 'Support Escalations',
    group: 'Operations',
    description: 'Review and resolve customer and driver support tickets.',
  },
  {
    id: 'ops_safety',
    label: 'Safety & SOS Response',
    group: 'Operations',
    description: 'Acknowledge and resolve emergency and safety incidents.',
  },
  {
    id: 'verify_drivers',
    label: 'Verify Driver KYC',
    group: 'Admin',
    description: 'Inspect uploaded KYC documents and approve or reject drivers.',
  },
  {
    id: 'view_analytics',
    label: 'View Business Analytics',
    group: 'Owner',
    description: 'Access Owner KPIs, revenue breakdowns, and CSV exports.',
  },
  {
    id: 'manage_pricing',
    label: 'Manage Pricing & Zones',
    group: 'Admin',
    description: 'Update Hyderabad fare rules and toggle active service areas.',
  },
  {
    id: 'manage_finance',
    label: 'Process Payouts & Refunds',
    group: 'Finance',
    description: 'Approve/reject driver payouts and process booking refunds.',
  },
  {
    id: 'manage_campaigns',
    label: 'Manage Campaigns',
    group: 'Growth',
    description: 'Create, edit, and toggle promotional discount codes.',
  },
  {
    id: 'manage_settings',
    label: 'Platform Settings',
    group: 'System',
    description: 'Modify global matching window, helpline, and registration settings.',
  },
  {
    id: 'view_diagnostics',
    label: 'System Diagnostics & Audit',
    group: 'Developer',
    description: 'Read masked integration health and audit event logs.',
  },
];

export const ALL_STAFF_PERMISSIONS: StaffPermission[] = STAFF_PERMISSION_OPTIONS.map((p) => p.id);

export const DEFAULT_PERMISSIONS_BY_WORKSPACE: Record<PrivilegedWorkspaceId, StaffPermission[]> = {
  operations: ['ops_dispatch', 'ops_support', 'ops_safety'],
  owner: ['view_analytics'],
  admin: ['verify_drivers', 'manage_pricing', 'manage_finance', 'manage_campaigns', 'manage_settings'],
  developer: ['view_diagnostics'],
};

export function isPrivilegedWorkspace(
  ws: PortalWorkspaceId,
): ws is PrivilegedWorkspaceId {
  return PRIVILEGED_WORKSPACES.includes(ws as PrivilegedWorkspaceId);
}

/**
 * Derives authorized workspaces and permissions strictly from trusted sources:
 * 1) Verified Super Admin identity (email_verified + configured owner email)
 * 2) Active `/admins/{uid}` staff access record managed exclusively by Super Admin
 *
 * NEVER trusts user-editable `users/{uid}.role` for privileged workspaces.
 */
export function resolveAccessRights(input: {
  isSuperAdmin: boolean;
  staffAccess: StaffAccessRecord | null;
  registeredRole?: 'customer' | 'driver' | 'admin' | 'super_admin' | null;
}): {
  allowedWorkspaces: Exclude<PortalWorkspaceId, 'onboarding'>[];
  permissions: StaffPermission[];
  hasPrivilegedAccess: boolean;
  roleLabel: string;
} {
  const { isSuperAdmin, staffAccess, registeredRole } = input;

  if (isSuperAdmin) {
    return {
      allowedWorkspaces: [...ALL_PORTAL_WORKSPACES],
      permissions: [...ALL_STAFF_PERMISSIONS],
      hasPrivilegedAccess: true,
      roleLabel: 'Super Admin',
    };
  }

  const workspaces = new Set<Exclude<PortalWorkspaceId, 'onboarding'>>();
  const perms = new Set<StaffPermission>();

  if (staffAccess && staffAccess.active !== false) {
    if (Array.isArray(staffAccess.allowedWorkspaces) && staffAccess.allowedWorkspaces.length > 0) {
      for (const ws of staffAccess.allowedWorkspaces) {
        if (isPrivilegedWorkspace(ws)) {
          workspaces.add(ws);
        }
      }
    } else if (staffAccess.role === 'admin' || staffAccess.role === 'super_admin') {
      // Legacy migration fallback for pre-RBAC /admins/{uid} records without allowedWorkspaces
      for (const ws of PRIVILEGED_WORKSPACES) {
        workspaces.add(ws);
      }
    }

    if (Array.isArray(staffAccess.permissions) && staffAccess.permissions.length > 0) {
      for (const perm of staffAccess.permissions) {
        if (ALL_STAFF_PERMISSIONS.includes(perm)) {
          perms.add(perm);
        }
      }
    } else if (
      !Array.isArray(staffAccess.permissions) &&
      (staffAccess.role === 'admin' || staffAccess.role === 'super_admin')
    ) {
      for (const perm of ALL_STAFF_PERMISSIONS) {
        perms.add(perm);
      }
    }
  }

  if (registeredRole === 'customer' || registeredRole === 'driver') {
    workspaces.add(registeredRole);
  }

  const allowedWorkspaces = Array.from(workspaces);
  const hasPrivilegedAccess = allowedWorkspaces.some((ws) => isPrivilegedWorkspace(ws));

  let roleLabel = 'User';
  if (hasPrivilegedAccess) {
    roleLabel = 'Authorized Staff';
  } else if (registeredRole === 'driver') {
    roleLabel = 'Driver Partner';
  } else if (registeredRole === 'customer') {
    roleLabel = 'Customer';
  }

  return {
    allowedWorkspaces,
    permissions: Array.from(perms),
    hasPrivilegedAccess,
    roleLabel,
  };
}
