'use client';

import React, { useState } from 'react';
import { useTelemetry } from '@/lib/telemetryContext';
import type { TeamMember } from '@/types';
import { hasPermission } from '@/lib/rbac';

const field = 'block mt-1 min-h-11 w-full rounded-lg border border-border-strong bg-white px-3';

function ContactForm({ onSaved }: { onSaved: (member: TeamMember) => void }) {
  const { currentUser, recordAuditAction } = useTelemetry();
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  if (!hasPermission(currentUser.role, 'team:invite')) return null;

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const name = String(fields.get('name') ?? '').trim();
    const email = String(fields.get('email') ?? '').trim();
    if (!name || !email) {
      setMessage('Enter a name and email address.');
      return;
    }
    setSaving(true);
    setMessage('');
    try {
      const response = await fetch('/api/v1/team', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({ name, email, role: fields.get('role') }),
      });
      if (!response.ok) throw new Error('Contact request failed');
      const result = await response.json();
      if (!result.success || !result.data?.id) throw new Error('Missing contact');
      onSaved(result.data);
      form.reset();
      setMessage('Contact saved. No email was sent.');
      void recordAuditAction(
        'team:add',
        'team_member',
        result.data.id,
        'Added a directory contact'
      );
    } catch {
      setMessage('Could not confirm the save. Check the directory before trying again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="rounded-xl border border-border bg-white p-4 text-sm">
      <fieldset disabled={saving}>
        <legend className="mb-3 font-semibold">Add a contact</legend>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <label className="min-w-0">
            Name
            <input className={field} name="name" required maxLength={100} />
          </label>
          <label className="min-w-0">
            Email
            <input className={field} name="email" required type="email" maxLength={254} />
          </label>
          <label className="min-w-0">
            Role label
            <select className={field} name="role" defaultValue="Developer">
              {['Admin', 'Developer', 'Responder', 'Viewer'].map((role) => (
                <option key={role}>{role}</option>
              ))}
            </select>
          </label>
          <button
            className="min-h-11 self-end rounded-lg bg-forest-800 px-3 font-semibold text-white disabled:opacity-60"
            type="submit"
          >
            {saving ? 'Saving…' : 'Save contact'}
          </button>
        </div>
      </fieldset>
      <p role="status" className="mt-2 text-ink-700">
        {message}
      </p>
    </form>
  );
}

function timestamp(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Time unavailable' : date.toLocaleString();
}

export function TeamView() {
  const { team, auditLogs } = useTelemetry();
  const [saved, setSaved] = useState<TeamMember[]>([]);
  const contacts = [
    ...saved.filter((item) => !team.some((member) => member.id === item.id)),
    ...team,
  ];
  return (
    <div className="space-y-6 pb-12 text-ink-900 [overflow-wrap:anywhere]">
      <header className="border-b border-border pb-4">
        <h1 className="font-display text-2xl font-bold sm:text-3xl">Team directory</h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-700">
          Only the workspace operator can sign in. Adding a contact sends no invitation and grants
          no access. Role labels describe responsibilities.
        </p>
      </header>
      <ContactForm onSaved={(member) => setSaved((previous) => [member, ...previous])} />
      <section>
        <h2 className="font-display text-lg font-semibold">Contacts ({contacts.length})</h2>
        {contacts.length === 0 && <p className="mt-2 text-sm text-ink-700">No contacts to show.</p>}
        <ul className="divide-y divide-border text-sm">
          {contacts.map((member) => (
            <li key={member.id} className="grid gap-1 py-3 sm:grid-cols-[1fr_2fr_auto]">
              <strong>{member.name}</strong>
              <span>{member.email}</span>
              <span className="text-forest-800">{member.role}</span>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h2 className="font-display text-lg font-semibold">Recent activity</h2>
        <p className="mt-1 text-sm text-ink-700">
          The shared operator login cannot identify who made a change. Reported notes come from the
          dashboard; older actor labels are unverified. This history is not complete or
          tamper-evident.
        </p>
        {auditLogs.length === 0 && (
          <p className="mt-3 text-sm text-ink-700">No activity to show.</p>
        )}
        <ol className="divide-y divide-border text-sm">
          {auditLogs.map((entry) => (
            <li key={entry.id} className="grid gap-2 py-3 md:grid-cols-[12rem_1fr]">
              <div className="text-ink-700">
                {timestamp(entry.createdAt)}
                <p>Actor label: {entry.actorName || 'Not recorded'}</p>
              </div>
              <div>
                <p className="mb-1 text-xs font-medium text-forest-800">
                  {entry.action.startsWith('operator:reported:')
                    ? 'Reported note'
                    : 'Recorded event'}
                </p>
                <strong>{entry.action.replace(/^operator:reported:/, '')}</strong> ·{' '}
                {entry.targetType} {entry.targetId}
                <p className="text-ink-700">{entry.details}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
