'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { TelemetryProvider } from '@/lib/telemetryContext';
import { Navbar } from '@/components/layout/Navbar';
import { AuthModal } from '@/components/modals/AuthModal';
import { ToastContainer } from '@/components/ui/ToastContainer';
import { LandingPageView } from '@/components/views/LandingPageView';
import { SignInView } from '@/components/views/SignInView';
import { RegisterView } from '@/components/views/RegisterView';

function LandingContent() {
  const router = useRouter();
  const [authView, setAuthView] = useState<'none' | 'login' | 'register'>('none');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode] = useState<'register' | 'login'>('register');

  const handleOpenAuth = (mode: 'register' | 'login' = 'register') => {
    setAuthView(mode);
  };

  const navigateToDashboard = (onboarding = false) => {
    router.push(onboarding ? '/dashboard?onboarding=1' : '/dashboard');
  };

  if (authView === 'login') {
    return (
      <div className="min-h-screen bg-background">
        <SignInView
          onSwitchToRegister={() => setAuthView('register')}
          onBackToLanding={() => setAuthView('none')}
          onSuccess={() => {
            setAuthView('none');
            navigateToDashboard(false);
          }}
        />
        <ToastContainer />
      </div>
    );
  }

  if (authView === 'register') {
    return (
      <div className="min-h-screen bg-background">
        <RegisterView
          onSwitchToLogin={() => setAuthView('login')}
          onBackToLanding={() => setAuthView('none')}
          onSuccess={() => {
            setAuthView('none');
            navigateToDashboard(true);
          }}
        />
        <ToastContainer />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar
        isLanding={true}
        setIsLanding={() => setAuthView('none')}
        onOpenAuth={handleOpenAuth}
      />
      <LandingPageView onOpenAuth={handleOpenAuth} onOpenApp={() => navigateToDashboard(false)} />
      <AuthModal
        isOpen={authModalOpen}
        initialMode={authModalMode}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={(mode) => navigateToDashboard(mode === 'register')}
      />
      <ToastContainer />
    </div>
  );
}

export function LandingClient() {
  return (
    <TelemetryProvider pollEnabled={false}>
      <LandingContent />
    </TelemetryProvider>
  );
}
