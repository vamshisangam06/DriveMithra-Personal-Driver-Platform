import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Plus,
  ShieldCheck,
  Trash2,
  UserCog,
} from 'lucide-react';
import {
  adminListStaffAccess,
  adminRevokeStaffAccess,
  adminSaveStaffAccess,
} from '../../services/firestore';
import type {
  PrivilegedWorkspaceId,
  StaffAccessRecord,
  StaffPermission,
} from '../../types/domain';
import {
  DEFAULT_PERMISSIONS_BY_WORKSPACE,
  PRIVILEGED_WORKSPACES,
  STAFF_PERMISSION_OPTIONS,
  WORKSPACE_META,
} from '../../utils/rbac';
import {
  Button,
  Card,
  ConfirmDialog,
  DataTable,
  ErrorBanner,
  LoadingSkeleton,
  Modal,
  StatusLabel,
} from '../ui/Primitives';

interface StaffManagementPanelProps {
  isSuperAdmin: boolean;
  searchTerm?: string;
}

export function StaffManagementPanel({ isSuperAdmin, searchTerm = '' }: StaffManagementPanelProps) {
  const [staff, setStaff] = useState<StaffAccessRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StaffAccessRecord | null>(null);
  const [uid, setUid] = useState('');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [active, setActive] = useState(true);
  const [selectedWorkspaces, setSelectedWorkspaces] = useState<PrivilegedWorkspaceId[]>([
    'operations',
  ]);
  const [selectedPermissions, setSelectedPermissions] = useState<StaffPermission[]>(
    DEFAULT_PERMISSIONS_BY_WORKSPACE.operations,
  );
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const [revokeTarget, setRevokeTarget] = useState<StaffAccessRecord | null>(null);

  const loadStaff = useCallback(async () => {
    if (!isSuperAdmin) return;
    setLoading(true);
    setError(null);
    try {
      const list = await adminListStaffAccess();
      setStaff(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load staff access records.');
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin]);

  useEffect(() => {
    void loadStaff();
  }, [loadStaff]);

  const openCreateModal = () => {
    setEditing(null);
    setUid('');
    setEmail('');
    setDisplayName('');
    setActive(true);
    setSelectedWorkspaces(['operations']);
    setSelectedPermissions([...DEFAULT_PERMISSIONS_BY_WORKSPACE.operations]);
    setNotes('');
    setError(null);
    setModalOpen(true);
  };

  const openEditModal = (record: StaffAccessRecord) => {
    setEditing(record);
    setUid(record.uid);
    setEmail(record.email ?? '');
    setDisplayName(record.displayName ?? '');
    setActive(record.active !== false);
    setSelectedWorkspaces(
      Array.isArray(record.allowedWorkspaces) && record.allowedWorkspaces.length > 0
        ? record.allowedWorkspaces
        : ['operations'],
    );
    setSelectedPermissions(Array.isArray(record.permissions) ? record.permissions : []);
    setNotes(record.notes ?? '');
    setError(null);
    setModalOpen(true);
  };

  const toggleWorkspace = (ws: PrivilegedWorkspaceId) => {
    setSelectedWorkspaces((prev) => {
      const exists = prev.includes(ws);
      const next = exists ? prev.filter((item) => item !== ws) : [...prev, ws];
      if (!exists) {
        setSelectedPermissions((cur) =>
          Array.from(new Set([...cur, ...DEFAULT_PERMISSIONS_BY_WORKSPACE[ws]])),
        );
      }
      return next;
    });
  };

  const togglePermission = (perm: StaffPermission) => {
    setSelectedPermissions((prev) =>
      prev.includes(perm) ? prev.filter((item) => item !== perm) : [...prev, perm],
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedWorkspaces.length === 0) {
      setError('Select at least one authorized workspace for this staff member.');
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await adminSaveStaffAccess({
        uid,
        email,
        displayName,
        active,
        allowedWorkspaces: selectedWorkspaces,
        permissions: selectedPermissions,
        notes,
        isEdit: Boolean(editing),
      });
      setModalOpen(false);
      setNotice(
        editing
          ? `Updated permissions for ${email || uid}.`
          : `Granted staff access to ${email || uid}.`,
      );
      await loadStaff();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save staff permissions.');
    } finally {
      setSaving(false);
    }
  };

  const handleRevoke = async () => {
    if (!revokeTarget) return;
    setError(null);
    setNotice(null);
    try {
      await adminRevokeStaffAccess(revokeTarget.uid, revokeTarget.email);
      setNotice(`Revoked privileged access for ${revokeTarget.email || revokeTarget.uid}.`);
      setRevokeTarget(null);
      await loadStaff();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to revoke staff access.');
      setRevokeTarget(null);
    }
  };

  if (!isSuperAdmin) {
    return (
      <Card>
        <div className="flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-[#12A89D] shrink-0 mt-0.5" />
          <div>
            <h2 className="text-base font-semibold text-[#14243A] font-display">
              Super Admin Access Required
            </h2>
            <p className="text-sm text-[#68778A] mt-1">
              Only the verified platform Super Admin can grant, modify, or revoke staff workspace
              permissions.
            </p>
          </div>
        </div>
      </Card>
    );
  }

  const q = searchTerm.trim().toLowerCase();
  const filtered = staff.filter(
    (s) =>
      !q ||
      s.uid.toLowerCase().includes(q) ||
      (s.email ?? '').toLowerCase().includes(q) ||
      (s.displayName ?? '').toLowerCase().includes(q) ||
      (s.allowedWorkspaces ?? []).some((w) => w.toLowerCase().includes(q)),
  );

  return (
    <div className="space-y-6">
      <Card className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#12A89D]/10 text-[#12A89D] flex items-center justify-center shrink-0">
            <UserCog className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-[#14243A] font-display">
              Staff & Workspace Permissions
            </h2>
            <p className="text-xs text-[#68778A] mt-0.5 max-w-2xl">
              One verified Super Admin controls access across all four enterprise portals. Staff
              records are stored in the protected allowlist, cannot self-escalate, and log every
              change to audit history.
            </p>
          </div>
        </div>
        <Button onClick={openCreateModal} className="shrink-0">
          <Plus className="w-4 h-4" />
          Add Staff Member
        </Button>
      </Card>

      {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}
      {notice ? (
        <div className="flex items-center gap-2.5 p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm">
          <CheckCircle2 className="w-4 h-4 text-[#16865B] shrink-0" />
          <span>{notice}</span>
        </div>
      ) : null}

      {loading ? (
        <Card>
          <LoadingSkeleton rows={4} />
        </Card>
      ) : (
        <DataTable
          rows={filtered}
          rowKey={(r) => r.uid}
          emptyTitle="No staff accounts configured"
          emptyDescription="Only the Super Admin currently holds privileged access. Add a staff UID to grant scoped Operations, Owner, Admin, or Developer access."
          columns={[
            {
              key: 'member',
              header: 'Staff Member',
              sortValue: (r) => r.displayName || r.email || r.uid,
              render: (r) => (
                <div className="min-w-0">
                  <p className="font-medium text-[#172B43] truncate">
                    {r.displayName || 'Unnamed Staff'}
                  </p>
                  <p className="text-xs text-[#68778A] truncate">{r.email || 'No email recorded'}</p>
                  <p className="text-[11px] font-mono text-slate-400 truncate mt-0.5">{r.uid}</p>
                </div>
              ),
            },
            {
              key: 'workspaces',
              header: 'Allowed Workspaces',
              render: (r) => {
                const list =
                  Array.isArray(r.allowedWorkspaces) && r.allowedWorkspaces.length > 0
                    ? r.allowedWorkspaces
                    : r.role === 'admin' || r.role === 'super_admin'
                      ? PRIVILEGED_WORKSPACES
                      : [];
                return (
                  <div className="flex flex-wrap gap-1.5">
                    {list.map((ws) => (
                      <StatusLabel key={ws} tone="info" label={WORKSPACE_META[ws]?.label ?? ws} />
                    ))}
                  </div>
                );
              },
            },
            {
              key: 'permissions',
              header: 'Actions',
              sortValue: (r) => (r.permissions ?? []).length,
              render: (r) => (
                <span className="text-xs text-[#68778A] tabular-nums">
                  {Array.isArray(r.permissions)
                    ? `${r.permissions.length} assigned`
                    : 'Legacy full'}
                </span>
              ),
            },
            {
              key: 'status',
              header: 'Status',
              sortValue: (r) => (r.active === false ? 'suspended' : 'active'),
              render: (r) => (
                <StatusLabel
                  tone={r.active === false ? 'danger' : 'success'}
                  label={r.active === false ? 'Suspended' : 'Active'}
                />
              ),
            },
            {
              key: 'actions',
              header: 'Manage',
              align: 'right',
              render: (r) => (
                <div className="inline-flex items-center gap-1.5">
                  <Button size="sm" variant="secondary" onClick={() => openEditModal(r)}>
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    aria-label={`Revoke access for ${r.email || r.uid}`}
                    onClick={() => setRevokeTarget(r)}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              ),
            },
          ]}
        />
      )}

      <Modal
        open={modalOpen}
        size="lg"
        title={editing ? 'Edit Staff Permissions' : 'Grant Restricted Staff Access'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-5">
          {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#172B43] mb-1">
                Firebase User UID *
              </label>
              <input
                required
                disabled={Boolean(editing)}
                value={uid}
                onChange={(e) => setUid(e.target.value)}
                placeholder="Paste verified staff user's Firebase Auth UID"
                className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm font-mono disabled:bg-slate-50 disabled:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#12A89D]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#172B43] mb-1">
                Display Name *
              </label>
              <input
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Ananya Rao"
                className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#12A89D]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#172B43] mb-1">
                Work Email *
              </label>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ananya@drivemithra.in"
                className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#12A89D]"
              />
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-[#14243A] mb-2">
              Allowed Workspaces *
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {PRIVILEGED_WORKSPACES.map((ws) => {
                const checked = selectedWorkspaces.includes(ws);
                return (
                  <label
                    key={ws}
                    className={`flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer transition-colors ${
                      checked
                        ? 'border-[#12A89D] bg-[#12A89D]/5'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleWorkspace(ws)}
                      className="mt-0.5 accent-[#12A89D]"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#14243A]">
                        {WORKSPACE_META[ws].label} Portal
                      </p>
                      <p className="text-[11px] text-[#68778A] mt-0.5">
                        {WORKSPACE_META[ws].description}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-[#14243A] mb-2">
              Action Permissions
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
              {STAFF_PERMISSION_OPTIONS.map((opt) => {
                const checked = selectedPermissions.includes(opt.id);
                return (
                  <label
                    key={opt.id}
                    className="flex items-start gap-2 p-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => togglePermission(opt.id)}
                      className="mt-0.5 accent-[#12A89D]"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#172B43]">{opt.label}</p>
                      <p className="text-[11px] text-[#68778A]">{opt.group}</p>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <label className="flex items-center gap-2 text-xs font-medium text-[#172B43] cursor-pointer">
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
                className="accent-[#12A89D]"
              />
              <span>Staff account active</span>
            </label>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={300}
              placeholder="Internal note (e.g. Shift lead — Hyderabad)"
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#12A89D]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : editing ? 'Save Permissions' : 'Grant Staff Access'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(revokeTarget)}
        title="Revoke Staff Access"
        message={`Remove all privileged workspace access for ${revokeTarget?.email || revokeTarget?.uid}? This takes effect immediately and is recorded in the audit log.`}
        confirmLabel="Revoke Access"
        destructive
        onConfirm={() => void handleRevoke()}
        onCancel={() => setRevokeTarget(null)}
      />
    </div>
  );
}
