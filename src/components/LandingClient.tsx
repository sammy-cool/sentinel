import React from 'react';
import { Navbar } from '@/components/layout/Navbar';
import { LandingPageView } from '@/components/views/LandingPageView';

export function LandingClient() {
  return (
    <>
      <a
        href="#product"
        className="sr-only focus:not-sr-only focus:fixed focus:z-50 focus:bg-white focus:p-4"
      >
        Skip to content
      </a>
      <Navbar isLanding />
      <LandingPageView />
    </>
  );
}
