'use client';

import React, { useState } from 'react';
import { useTelemetry } from '@/lib/telemetryContext';
import { BrandLogo } from '@/components/ui/BrandLogo';
import {
  ArrowLeft,
  ArrowRight,
  ShieldCheck,
  Lock,
  Mail,
  User,
  Building,
  Eye,
  EyeOff,
} from 'lucide-react';

interface RegisterViewProps {
  onSwitchToLogin: () => void;
  onBackToLanding: () => void;
  onSuccess: () => void;
}

export function RegisterView({ onSwitchToLogin, onBackToLanding, onSuccess }: RegisterViewProps) {
  const { setCurrentUser, addToast } = useTelemetry();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [organization, setOrganization] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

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
          token: `snt_auth_${
            typeof crypto !== 'undefined' && crypto.randomUUID
              ? crypto.randomUUID().replace(/-/g, '')
              : Date.now().toString(36)
          }`,
          loginAt: new Date().toISOString(),
        })
      );
    }

    addToast({
      type: 'success',
      title: 'Workspace Initialized',
      message: `${finalOrg} created successfully. Welcome, ${finalName}!`,
    });

    onSuccess();
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#FAF9F5] text-[#1F2923] selection:bg-forest-100 selection:text-forest-900">
      {/* Left Column: Serene Editorial Brand Frame (Figma Artboard 4) */}
      <div className="w-full lg:w-1/2 bg-[#E0EEE4] border-b lg:border-b-0 lg:border-r border-[#CEE4D5] p-8 sm:p-12 lg:p-16 flex flex-col justify-between">
        <div>
          <button
            onClick={onBackToLanding}
            className="inline-flex items-center gap-2 text-xs font-medium text-forest-900 hover:text-forest-700 transition-colors mb-8 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Return to overview</span>
          </button>

          <BrandLogo size="md" showTagline />

          <div className="mt-12 sm:mt-16 space-y-5">
            <h1 className="font-serif text-3xl sm:text-5xl font-bold tracking-tight text-[#103623] leading-[1.12]">
              A little setup. <br />
              <span className="italic font-normal">A lot more clarity.</span>
            </h1>

            <p className="text-sm sm:text-base text-[#2E4F3B] leading-relaxed max-w-md">
              Deep observability across your web apps, servers, APIs, and real user experience.
              Quiet, human, and unified in a single calm pane of glass.
            </p>

            <div className="pt-4 space-y-2.5 text-xs text-[#20442D] font-medium">
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-forest-700" />
                <span>Connect a test application using the project ingestion key</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-forest-700" />
                <span>Self-hosted open-source software</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-forest-700" />
                <span>One shared operator workspace in this pre-release</span>
              </div>
            </div>
          </div>
        </div>

        <div className="pt-12 text-[11px] text-[#416950] font-mono">
          Sentinel • Open-source pre-release • Demo interface
        </div>
      </div>

      {/* Right Column: Clean Registration Form */}
      <div className="w-full lg:w-1/2 p-8 sm:p-12 lg:p-16 flex flex-col justify-center max-w-xl mx-auto lg:max-w-none">
        <div className="max-w-md w-full mx-auto space-y-6">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-forest-700 font-mono">
              Get Started
            </span>
            <h2 className="font-serif text-2xl sm:text-3xl font-bold text-ink-900 mt-1">
              Create your account
            </h2>
            <p className="text-xs text-ink-600 mt-1">
              Already have an account?{' '}
              <button
                type="button"
                onClick={onSwitchToLogin}
                className="text-forest-800 font-semibold hover:underline cursor-pointer"
              >
                Sign in →
              </button>
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-ink-800 mb-1">Full Name</label>
              <div className="relative">
                <User className="w-4 h-4 text-ink-400 absolute left-3 top-2.5 pointer-events-none" />
                <input
                  type="text"
                  required
                  placeholder="e.g. Alex Rivera"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-border bg-white text-ink-900 placeholder:text-ink-400 focus:outline-none focus:ring-2 focus:ring-forest-600 transition-all shadow-2xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-800 mb-1">Work Email</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-ink-400 absolute left-3 top-2.5 pointer-events-none" />
                <input
                  type="email"
                  required
                  placeholder="alex@acmecorp.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-border bg-white text-ink-900 placeholder:text-ink-400 focus:outline-none focus:ring-2 focus:ring-forest-600 transition-all shadow-2xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-800 mb-1">
                Organization / Fleet Name
              </label>
              <div className="relative">
                <Building className="w-4 h-4 text-ink-400 absolute left-3 top-2.5 pointer-events-none" />
                <input
                  type="text"
                  required
                  placeholder="e.g. E-Commerce Core"
                  value={organization}
                  onChange={(e) => setOrganization(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-border bg-white text-ink-900 placeholder:text-ink-400 focus:outline-none focus:ring-2 focus:ring-forest-600 transition-all shadow-2xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-800 mb-1">
                Create Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-ink-400 absolute left-3 top-2.5 pointer-events-none" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  placeholder="Minimum 8 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-9 pr-9 py-2 text-xs rounded-xl border border-border bg-white text-ink-900 placeholder:text-ink-400 focus:outline-none focus:ring-2 focus:ring-forest-600 transition-all shadow-2xs"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-2.5 text-ink-400 hover:text-ink-700"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 px-4 bg-forest-800 hover:bg-forest-900 text-white font-semibold text-xs rounded-xl transition-all shadow-sm flex items-center justify-center gap-2 cursor-pointer mt-2"
            >
              <span>Create account</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </form>

          {/* Footnote card */}
          <div className="p-4 rounded-xl border border-border bg-white shadow-2xs space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-forest-900">
              <ShieldCheck className="w-4 h-4 text-forest-700" />
              <span>Demo access only</span>
            </div>
            <p className="text-[11px] text-ink-600 leading-relaxed">
              This demonstration does not create an authenticated account. In the deployed
              workspace, the operator controls all projects; use only non-sensitive test data.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
