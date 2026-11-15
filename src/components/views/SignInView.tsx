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
  Eye,
  EyeOff,
  Sparkles,
} from 'lucide-react';

interface SignInViewProps {
  onSwitchToRegister: () => void;
  onBackToLanding: () => void;
  onSuccess: () => void;
}

export function SignInView({ onSwitchToRegister, onBackToLanding, onSuccess }: SignInViewProps) {
  const { setCurrentUser, addToast } = useTelemetry();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const finalEmail = email.trim() || 'lead-engineer@sentinel.dev';
    const finalName = finalEmail.split('@')[0] || 'Team Lead';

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
          organization: 'Production Fleet',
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
      title: 'Welcome Back',
      message: `Signed in as ${finalName} (Owner). Telemetry stream connected.`,
    });

    onSuccess();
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
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#FAF9F5] text-[#1F2923] selection:bg-forest-100 selection:text-forest-900">
      {/* Left Column: Serene Editorial Brand Frame (Figma Artboard 3) */}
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
              Welcome back to <br />
              <span className="italic font-normal">the bigger picture.</span>
            </h1>

            <p className="text-sm sm:text-base text-[#2E4F3B] leading-relaxed max-w-md">
              Quiet, calm telemetry for the health of modern applications. Crafted for engineering
              teams that value deep clarity over neon noise.
            </p>

            <div className="pt-4 space-y-2.5 text-xs text-[#20442D] font-medium">
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-forest-700" />
                <span>Zero dark-room fatigue & ambient visual harmony</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-forest-700" />
                <span>24/7 continuous signal streaming & proactive alerts</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-forest-700" />
                <span>Deterministic root-cause evidence without hallucination</span>
              </div>
            </div>
          </div>
        </div>

        <div className="pt-12 text-[11px] text-[#416950] font-mono">
          Sentinel Enterprise • SOC2 Type II Certified • GDPR & HIPAA Ready
        </div>
      </div>

      {/* Right Column: Clean Credentials Form */}
      <div className="w-full lg:w-1/2 p-8 sm:p-12 lg:p-16 flex flex-col justify-center max-w-xl mx-auto lg:max-w-none">
        <div className="max-w-md w-full mx-auto space-y-6">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-forest-700 font-mono">
              Workspace Access
            </span>
            <h2 className="font-serif text-2xl sm:text-3xl font-bold text-ink-900 mt-1">
              Sign in to Sentinel
            </h2>
            <p className="text-xs text-ink-600 mt-1">
              New to Sentinel?{' '}
              <button
                type="button"
                onClick={onSwitchToRegister}
                className="text-forest-800 font-semibold hover:underline cursor-pointer"
              >
                Create your account →
              </button>
            </p>
          </div>

          {/* Quick SSO Access */}
          <button
            type="button"
            onClick={handleDemoAccess}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-border bg-white hover:bg-paper-100 text-ink-800 text-xs font-semibold transition-all shadow-2xs"
          >
            <Sparkles className="w-4 h-4 text-forest-700" />
            <span>Explore with Demo Console (Lead SRE)</span>
          </button>

          <div className="flex items-center gap-3">
            <div className="h-px bg-border flex-1" />
            <span className="text-[11px] text-ink-400 font-mono uppercase">or with email</span>
            <div className="h-px bg-border flex-1" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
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
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-ink-800">Password</label>
                <button
                  type="button"
                  onClick={() =>
                    addToast({
                      type: 'info',
                      title: 'Password Reset',
                      message: 'Instructions dispatched to registered email.',
                    })
                  }
                  className="text-[11px] text-forest-700 hover:underline"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-ink-400 absolute left-3 top-2.5 pointer-events-none" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  placeholder="••••••••••••"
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

            <div className="flex items-center justify-between text-xs text-ink-600 pt-1">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="rounded border-border text-forest-700 focus:ring-forest-600"
                />
                <span>Remember this device</span>
              </label>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 px-4 bg-forest-800 hover:bg-forest-900 text-white font-semibold text-xs rounded-xl transition-all shadow-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Sign in</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </form>

          {/* Security footnote card */}
          <div className="p-4 rounded-xl border border-border bg-white shadow-2xs space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-forest-900">
              <ShieldCheck className="w-4 h-4 text-forest-700" />
              <span>A note on security</span>
            </div>
            <p className="text-[11px] text-ink-600 leading-relaxed">
              Sentinel enforces strict multi-tenant boundary isolation. Ingestion keys are
              cryptographically scoped per project and sensitive headers are scrubbed locally.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
