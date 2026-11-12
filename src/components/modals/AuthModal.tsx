'use client';

import React, { useState } from 'react';
import { useTelemetry } from '@/lib/telemetryContext';
import { BrandLogo } from '@/components/ui/BrandLogo';
import {
  X,
  ArrowRight,
  ShieldCheck,
  Lock,
  Mail,
  User,
  Building,
  Sparkles,
} from 'lucide-react';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function AuthModal({ isOpen, onClose, onSuccess }: AuthModalProps) {
  const { setCurrentUser, addToast } = useTelemetry();
  const [mode, setMode] = useState<'register' | 'login'>('register');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [organization, setOrganization] = useState('');
  const [password, setPassword] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const finalName = name.trim() || email.split('@')[0] || 'Team Lead';
    const finalEmail = email.trim() || 'engineer@sentinel.dev';
    const finalOrg = organization.trim() || 'Production Fleet';

    const userObj = {
      id: `usr-${Date.now()}`,
      name: finalName,
      email: finalEmail,
      role: 'Owner' as const,
      avatarBg: finalName.substring(0, 2).toUpperCase(),
      status: 'active' as const,
      lastActive: 'Just now',
    };

    setCurrentUser(userObj);

    if (typeof window !== 'undefined') {
      localStorage.setItem(
        'sentinel_session',
        JSON.stringify({
          user: userObj,
          organization: finalOrg,
          token: `snt_auth_${Math.random().toString(36).substring(2, 14)}`,
          loginAt: new Date().toISOString(),
        })
      );
    }

    addToast({
      type: 'success',
      title: mode === 'register' ? 'Workspace Ready' : 'Welcome Back',
      message: `${finalOrg} initialized. You are signed in as ${finalName} (Owner).`,
    });

    onSuccess();
    onClose();
  };

  const handleDemoAccess = () => {
    const userObj = {
      id: 'usr-demo-lead',
      name: 'Lead SRE',
      email: 'sre-lead@sentinel.dev',
      role: 'Owner' as const,
      avatarBg: 'LS',
      status: 'active' as const,
      lastActive: 'Just now',
    };

    setCurrentUser(userObj);

    if (typeof window !== 'undefined') {
      localStorage.setItem(
        'sentinel_session',
        JSON.stringify({
          user: userObj,
          organization: 'Sandbox Workspace',
          token: 'snt_demo_token',
          loginAt: new Date().toISOString(),
        })
      );
    }

    addToast({
      type: 'info',
      title: 'Demo Console Access',
      message: 'Signed in with Owner permissions in Sandbox Workspace.',
    });

    onSuccess();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink-900/60 backdrop-blur-xs animate-fadeIn">
      <div className="fixed inset-0" onClick={onClose} />

      <div className="relative w-full max-w-md bg-white rounded-2xl shadow-dropdown border border-border p-6 z-10 space-y-5">
        {/* Header */}
        <div className="flex items-start justify-between pb-3 border-b border-border">
          <div>
            <BrandLogo size="sm" />
            <p className="text-xs text-ink-500 mt-1">
              {mode === 'register' ? 'Register your private organization' : 'Sign in to your Sentinel console'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-ink-400 hover:text-ink-800 hover:bg-paper-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Selector Tabs */}
        <div className="flex items-center p-1 bg-paper-100 rounded-lg text-xs font-semibold">
          <button
            onClick={() => setMode('register')}
            className={`flex-1 py-1.5 rounded-md transition-all ${
              mode === 'register'
                ? 'bg-white text-forest-800 shadow-2xs'
                : 'text-ink-600 hover:text-ink-900'
            }`}
          >
            Create Workspace (Sign Up)
          </button>
          <button
            onClick={() => setMode('login')}
            className={`flex-1 py-1.5 rounded-md transition-all ${
              mode === 'login'
                ? 'bg-white text-forest-800 shadow-2xs'
                : 'text-ink-600 hover:text-ink-900'
            }`}
          >
            Sign In
          </button>
        </div>

        {/* Auth Form */}
        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          {mode === 'register' && (
            <div>
              <label className="block font-semibold text-ink-800 mb-1">
                Full Name
              </label>
              <div className="relative">
                <User className="w-3.5 h-3.5 text-ink-400 absolute left-3 top-3" />
                <input
                  type="text"
                  required
                  placeholder="e.g. Alex Rivera"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-border bg-paper-50 focus:bg-white text-ink-900 focus:outline-none focus:ring-2 focus:ring-forest-600"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block font-semibold text-ink-800 mb-1">
              Work Email Address
            </label>
            <div className="relative">
              <Mail className="w-3.5 h-3.5 text-ink-400 absolute left-3 top-3" />
              <input
                type="email"
                required
                placeholder="engineer@company.dev"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-border bg-paper-50 focus:bg-white text-ink-900 focus:outline-none focus:ring-2 focus:ring-forest-600"
              />
            </div>
          </div>

          {mode === 'register' && (
            <div>
              <label className="block font-semibold text-ink-800 mb-1">
                Organization / Workspace Name
              </label>
              <div className="relative">
                <Building className="w-3.5 h-3.5 text-ink-400 absolute left-3 top-3" />
                <input
                  type="text"
                  required
                  placeholder="e.g. Acme Technologies"
                  value={organization}
                  onChange={(e) => setOrganization(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-border bg-paper-50 focus:bg-white text-ink-900 focus:outline-none focus:ring-2 focus:ring-forest-600"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block font-semibold text-ink-800 mb-1">
              Password
            </label>
            <div className="relative">
              <Lock className="w-3.5 h-3.5 text-ink-400 absolute left-3 top-3" />
              <input
                type="password"
                required
                placeholder="••••••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-border bg-paper-50 focus:bg-white text-ink-900 focus:outline-none focus:ring-2 focus:ring-forest-600"
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full py-2.5 mt-2 bg-forest-800 hover:bg-forest-900 text-white font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 shadow-2xs text-xs"
          >
            <span>{mode === 'register' ? 'Create Free Workspace' : 'Sign In to Workspace'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </form>

        {/* Divider & Instant Demo Mode */}
        <div className="pt-2 border-t border-border space-y-2 text-center">
          <button
            onClick={handleDemoAccess}
            className="w-full py-2 bg-paper-100 hover:bg-paper-200 text-ink-700 text-xs font-medium rounded-lg transition-colors flex items-center justify-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5 text-forest-700" />
            <span>Instant Demo Access (No Password Required)</span>
          </button>
          <span className="text-[10px] text-ink-400 block">
            Self-hosted, air-gapped ready • 100% data remains on your machine
          </span>
        </div>
      </div>
    </div>
  );
}
