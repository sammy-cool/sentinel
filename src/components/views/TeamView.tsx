'use client';

import React, { useState, useEffect } from 'react';
import { useTelemetry } from '@/lib/telemetryContext';
import { TeamMember } from '@/types';
import { hasPermission } from '@/lib/rbac';
import {
  Users,
  Plus,
  Shield,
  CheckCircle2,
  Mail,
  MoreVertical,
  X,
  Lock,
} from 'lucide-react';

export function TeamView() {
  const { team, currentUser, addToast } = useTelemetry();
  const canInvite = hasPermission(currentUser.role, 'team:invite');
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<TeamMember['role']>('Developer');

  // Lock scroll and handle Escape key for modal
  useEffect(() => {
    if (!inviteModalOpen) return;
    const orig = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setInviteModalOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = orig;
      window.removeEventListener('keydown', handleKey);
    };
  }, [inviteModalOpen]);

  const handleSendInvite = async () => {
    if (!inviteEmail.trim()) return;
    const name = inviteName.trim() || inviteEmail.split('@')[0];
    try {
      const res = await fetch('/api/v1/team', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email: inviteEmail.trim(), role: inviteRole }),
      });
      if (res.ok) {
        addToast({
          type: 'success',
          title: 'Team Member Invited',
          message: `${name} has been added to organization as ${inviteRole}.`,
        });
      }
    } catch (_) {}

    setInviteModalOpen(false);
    setInviteName('');
    setInviteEmail('');
  };

  const roleBadges: Record<TeamMember['role'], string> = {
    Owner: 'bg-forest-100 text-forest-800 font-bold',
    Admin: 'bg-forest-50 text-forest-700 font-semibold',
    Developer: 'bg-paper-200 text-ink-800',
    Responder: 'bg-coral-100 text-coral-800 font-semibold',
    Viewer: 'bg-paper-100 text-ink-600',
  };

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-border">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-forest-700">
            <Users className="w-3.5 h-3.5" />
            <span>Role-Based Access Control (RBAC)</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl text-ink-900 font-bold mt-1">
            Team & Access Permissions
          </h1>
          <p className="text-xs sm:text-sm text-ink-600 mt-1 max-w-2xl leading-relaxed">
            Manage organization team members, assign fine-grained RBAC roles, and inspect administrative audit logs.
          </p>
        </div>

        {canInvite ? (
          <button
            onClick={() => setInviteModalOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-forest-800 text-white text-xs font-semibold hover:bg-forest-900 transition-colors shadow-2xs self-start md:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>Invite Member</span>
          </button>
        ) : (
          <div className="text-xs px-3 py-1.5 rounded-lg bg-paper-100 border border-border text-ink-500 font-medium">
            Role: {currentUser.role} (Cannot invite members)
          </div>
        )}
      </div>

      {/* Team Table */}
      <div className="p-5 bg-white rounded-xl border border-border shadow-soft">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-display text-base font-semibold text-ink-900">
            Active Organization Members ({team.length})
          </h3>
          <span className="text-xs text-ink-500 font-mono">Workspace Role-Based Access Control</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-paper-100 text-ink-500 font-semibold border-b border-border">
              <tr>
                <th className="py-2.5 px-3">Member Name & Email</th>
                <th className="py-2.5 px-3">Assigned Role</th>
                <th className="py-2.5 px-3">Account Status</th>
                <th className="py-2.5 px-3">Last Active</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {team.map((member) => (
                <tr key={member.id} className="hover:bg-paper-50 transition-colors">
                  <td className="py-3 px-3 flex items-center gap-3">
                    <div
                      className={`w-7 h-7 rounded-full text-white text-xs font-bold flex items-center justify-center ${member.avatarBg}`}
                    >
                      {member.name.substring(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <div className="font-semibold text-ink-900">{member.name}</div>
                      <div className="text-[11px] text-ink-500 font-mono">{member.email}</div>
                    </div>
                  </td>
                  <td className="py-3 px-3">
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded uppercase ${
                        roleBadges[member.role]
                      }`}
                    >
                      {member.role}
                    </span>
                  </td>
                  <td className="py-3 px-3">
                    <span className="inline-flex items-center gap-1 text-[11px] text-forest-700 font-medium">
                      <CheckCircle2 className="w-3 h-3 text-forest-600" />
                      Active (MFA Enforced)
                    </span>
                  </td>
                  <td className="py-3 px-3 text-ink-500 font-mono">{member.lastActive}</td>
                  <td className="py-3 px-3 text-right">
                    <button className="text-ink-400 hover:text-ink-700 p-1 rounded">
                      <MoreVertical className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Invite Member Modal */}
      {inviteModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-ink-900/40 backdrop-blur-sm animate-fadeIn"
          role="dialog"
          aria-modal="true"
        >
          <div className="fixed inset-0" onClick={() => setInviteModalOpen(false)} aria-hidden="true" />
          <div className="relative w-full max-w-md max-h-[92vh] overflow-y-auto bg-white rounded-xl shadow-2xl border border-border p-5 sm:p-6 z-10 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <h3 className="font-display text-lg font-bold text-ink-900">
                Invite Team Member
              </h3>
              <button
                onClick={() => setInviteModalOpen(false)}
                className="p-1 rounded text-ink-400 hover:text-ink-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-ink-700 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. Liam Gallagher"
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-border text-xs text-ink-900 focus:outline-none focus:ring-2 focus:ring-forest-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-700 mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  placeholder="engineer@sentinel.dev"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-border text-xs text-ink-900 focus:outline-none focus:ring-2 focus:ring-forest-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-700 mb-1">
                  Select Role & Permissions
                </label>
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-lg border border-border bg-paper-50 text-xs text-ink-800"
                >
                  <option value="Admin">Admin (Full project & member access)</option>
                  <option value="Developer">Developer (Ingestion, traces, dashboards)</option>
                  <option value="Responder">Responder (Incident command & mitigation)</option>
                  <option value="Viewer">Viewer (Read-only dashboards)</option>
                </select>
              </div>
            </div>

            <div className="pt-3 border-t border-border flex justify-end gap-2">
              <button
                onClick={() => setInviteModalOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-border text-xs text-ink-600 hover:bg-paper-100"
              >
                Cancel
              </button>
              <button
                onClick={handleSendInvite}
                disabled={!inviteEmail.trim()}
                className="px-4 py-1.5 rounded-lg bg-forest-800 text-white text-xs font-semibold hover:bg-forest-900 disabled:opacity-50"
              >
                Send Invite
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
