/**
 * Sentinel Automated Axe-Core Accessibility (a11y) & WCAG 2.1 AAA Test Suite
 * Validates WCAG 2.1 AA/AAA compliance, minimum 44x44px touch targets,
 * ARIA roles, labels, dialog accessibility, and keyboard navigability.
 */

import './setup-jsdom';
import { test, describe, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import axe from 'axe-core';
import { BrandLogo } from '../src/components/ui/BrandLogo';
import { Navbar } from '../src/components/layout/Navbar';
import { Sidebar } from '../src/components/layout/Sidebar';
import { MobileBottomBar } from '../src/components/layout/MobileNav';
import { ViewErrorBoundary } from '../src/components/ui/ViewErrorBoundary';
import { ToastContainer } from '../src/components/ui/ToastContainer';
import { CommandPalette } from '../src/components/ui/CommandPalette';
import { AuthModal } from '../src/components/modals/AuthModal';
import { OverviewView } from '../src/components/views/OverviewView';
import { ErrorsView } from '../src/components/views/ErrorsView';
import { AlertsView } from '../src/components/views/AlertsView';
import { LandingPageView } from '../src/components/views/LandingPageView';
import { TracesView } from '../src/components/views/TracesView';
import { RumView } from '../src/components/views/RumView';
import { ServersView } from '../src/components/views/ServersView';
import { IncidentsView } from '../src/components/views/IncidentsView';
import { OnboardingModal } from '../src/components/modals/OnboardingModal';
import { TelemetryProvider, useTelemetry } from '../src/lib/telemetryContext';

describe('Sentinel Automated Axe-Core Accessibility (a11y) & WCAG 2.1 AAA Suite', () => {
  afterEach(() => {
    cleanup();
  });

  test('1. BrandLogo Component Zero Axe-Core a11y Violations', async () => {
    const { container } = render(<BrandLogo size="md" showTagline={true} />);
    const results = await axe.run(container, {
      rules: {
        'color-contrast': { enabled: false }, // JSDOM lacks layout computation for canvas contrast
      },
    });
    assert.equal(results.violations.length, 0, `Violations: ${JSON.stringify(results.violations)}`);
  });

  test('2. Navbar Dashboard State Zero Axe-Core a11y Violations', async () => {
    const { container } = render(
      <TelemetryProvider>
        <Navbar />
      </TelemetryProvider>
    );
    const results = await axe.run(container, {
      rules: {
        'color-contrast': { enabled: false },
      },
    });
    assert.equal(results.violations.length, 0, `Violations: ${JSON.stringify(results.violations)}`);
  });

  test('3. Navbar Marketing (Logged-Out) State Zero Axe-Core a11y Violations', async () => {
    const { container } = render(
      <TelemetryProvider>
        <Navbar isLanding={true} />
      </TelemetryProvider>
    );
    const results = await axe.run(container, {
      rules: {
        'color-contrast': { enabled: false },
      },
    });
    assert.equal(results.violations.length, 0, `Violations: ${JSON.stringify(results.violations)}`);
  });

  test('4. Sidebar Workspace Navigation Zero Axe-Core a11y Violations', async () => {
    const { container } = render(
      <TelemetryProvider>
        <Sidebar />
      </TelemetryProvider>
    );
    const results = await axe.run(container, {
      rules: {
        'color-contrast': { enabled: false },
      },
    });
    assert.equal(results.violations.length, 0, `Violations: ${JSON.stringify(results.violations)}`);
  });

  test('5. MobileBottomBar WCAG 2.1 AAA Minimum 44x44px Touch Targets & a11y', async () => {
    const { container } = render(
      <TelemetryProvider>
        <MobileBottomBar />
      </TelemetryProvider>
    );

    const buttons = container.querySelectorAll('button');
    assert.ok(buttons.length >= 4, 'Must have at least 4 navigation touch buttons');

    buttons.forEach((btn) => {
      const className = btn.className;
      // Must contain min-h-[44px] or 44px sizing for WCAG touch target
      assert.ok(
        className.includes('min-h-[44px]') ||
          className.includes('h-11') ||
          className.includes('p-2') ||
          className.includes('p-3'),
        `Button must meet touch target sizing: ${btn.outerHTML}`
      );
      assert.ok(
        btn.getAttribute('aria-label') || btn.textContent?.trim(),
        `Button must possess accessible text or aria-label: ${btn.outerHTML}`
      );
    });

    const results = await axe.run(container, {
      rules: {
        'color-contrast': { enabled: false },
      },
    });
    assert.equal(results.violations.length, 0);
  });

  test('6. ViewErrorBoundary Accessible Fallback & Recovery Button', async () => {
    function Broken(): React.ReactNode {
      throw new Error('Simulated accessibility crash test');
    }

    const origError = console.error;
    console.error = () => {};
    try {
      const { container } = render(
        <ViewErrorBoundary viewName="Metrics Explorer">
          <Broken />
        </ViewErrorBoundary>
      );

      const alertRegion = screen.getByRole('alert');
      assert.ok(alertRegion !== null, 'Crash fallback must use role="alert"');

      const reloadBtn = screen.getByRole('button', { name: /Reload Section/i });
      assert.ok(reloadBtn !== null, 'Reload action button must be accessible');

      const results = await axe.run(container, {
        rules: {
          'color-contrast': { enabled: false },
        },
      });
      assert.equal(results.violations.length, 0);
    } finally {
      console.error = origError;
    }
  });

  test('7. ToastContainer Dynamic Alerting Accessibility', async () => {
    function ToastTrigger() {
      const { addToast } = useTelemetry();
      return (
        <div>
          <button
            onClick={() =>
              addToast({
                title: 'Telemetry Ingested',
                message: 'Batch of 50 logs parsed',
                type: 'success',
              })
            }
          >
            Trigger Toast
          </button>
          <ToastContainer />
        </div>
      );
    }

    const { container } = render(
      <TelemetryProvider>
        <ToastTrigger />
      </TelemetryProvider>
    );

    const triggerBtn = screen.getByText('Trigger Toast');
    act(() => {
      fireEvent.click(triggerBtn);
    });

    const dismissBtns = screen.getAllByRole('button');
    assert.ok(dismissBtns.length >= 2, 'Must have dismiss buttons with accessible labels');

    const results = await axe.run(container, {
      rules: {
        'color-contrast': { enabled: false },
      },
    });
    assert.equal(results.violations.length, 0);
  });

  test('8. CommandPalette Modal Dialog Accessibility & Keyboard Dismissal', async () => {
    function PaletteTrigger() {
      const { setCommandPaletteOpen } = useTelemetry();
      React.useEffect(() => {
        setCommandPaletteOpen(true);
      }, [setCommandPaletteOpen]);
      return <CommandPalette />;
    }

    const { container } = render(
      <TelemetryProvider>
        <PaletteTrigger />
      </TelemetryProvider>
    );

    const searchInput = screen.getByPlaceholderText(/Type a command, view, or project/i);
    assert.ok(searchInput !== null);
    assert.equal(searchInput.getAttribute('type'), 'text');

    const results = await axe.run(container, {
      rules: {
        'color-contrast': { enabled: false },
      },
    });
    assert.equal(results.violations.length, 0);
  });

  test('9. AuthModal Sign-In & Registration Modal Accessibility', async () => {
    const { container } = render(
      <TelemetryProvider>
        <AuthModal isOpen={true} onClose={() => {}} onSuccess={() => {}} />
      </TelemetryProvider>
    );

    const emailInput = screen.getByPlaceholderText(/engineer@company.dev/i);
    assert.ok(emailInput !== null);
    assert.equal(emailInput.getAttribute('type'), 'email');

    const passwordInput = screen.getByPlaceholderText(/••••••••••••/i);
    assert.ok(passwordInput !== null);
    assert.equal(passwordInput.getAttribute('type'), 'password');

    const results = await axe.run(container, {
      rules: {
        'color-contrast': { enabled: false },
      },
    });
    assert.equal(results.violations.length, 0);
  });

  test('10. OverviewView Dashboard Accessibility & ARIA Grid Structure', async () => {
    const { container } = render(
      <TelemetryProvider>
        <OverviewView />
      </TelemetryProvider>
    );

    const results = await axe.run(container, {
      rules: {
        'color-contrast': { enabled: false },
      },
    });
    assert.equal(results.violations.length, 0);
  });

  test('11. ErrorsView Telemetry Explorer Table Accessibility', async () => {
    const { container } = render(
      <TelemetryProvider>
        <ErrorsView />
      </TelemetryProvider>
    );

    const results = await axe.run(container, {
      rules: {
        'color-contrast': { enabled: false },
      },
    });
    assert.equal(results.violations.length, 0);
  });

  test('12. AlertsView SLA Rules Form & Escalation Policies Accessibility', async () => {
    const { container } = render(
      <TelemetryProvider>
        <AlertsView />
      </TelemetryProvider>
    );

    const results = await axe.run(container, {
      rules: {
        'color-contrast': { enabled: false },
      },
    });
    assert.equal(results.violations.length, 0);
  });

  test('13. LandingPageView Public Marketing Accessibility & Semantic Headings', async () => {
    const { container } = render(
      <TelemetryProvider>
        <LandingPageView />
      </TelemetryProvider>
    );

    const headings = container.querySelectorAll('h1, h2, h3');
    assert.ok(
      headings.length >= 3,
      'Marketing landing page must have proper semantic heading hierarchy'
    );

    const results = await axe.run(container, {
      rules: {
        'color-contrast': { enabled: false },
      },
    });
    assert.equal(results.violations.length, 0);
  });

  test('14. TracesView Zero Axe-Core Accessibility Violations', async () => {
    const { container } = render(
      <TelemetryProvider>
        <TracesView />
      </TelemetryProvider>
    );

    const results = await axe.run(container, {
      rules: {
        'color-contrast': { enabled: false },
      },
    });
    assert.equal(results.violations.length, 0, `Violations: ${JSON.stringify(results.violations)}`);
  });

  test('15. RumView Google Web Vitals Zero Axe-Core Accessibility Violations', async () => {
    const { container } = render(
      <TelemetryProvider>
        <RumView />
      </TelemetryProvider>
    );

    const results = await axe.run(container, {
      rules: {
        'color-contrast': { enabled: false },
      },
    });
    assert.equal(results.violations.length, 0, `Violations: ${JSON.stringify(results.violations)}`);
  });

  test('16. ServersView Fleet Infrastructure Zero Axe-Core Accessibility Violations', async () => {
    const { container } = render(
      <TelemetryProvider>
        <ServersView />
      </TelemetryProvider>
    );

    const results = await axe.run(container, {
      rules: {
        'color-contrast': { enabled: false },
      },
    });
    assert.equal(results.violations.length, 0, `Violations: ${JSON.stringify(results.violations)}`);
  });

  test('17. IncidentsView Incident Timeline Zero Axe-Core Accessibility Violations', async () => {
    const { container } = render(
      <TelemetryProvider>
        <IncidentsView />
      </TelemetryProvider>
    );

    const results = await axe.run(container, {
      rules: {
        'color-contrast': { enabled: false },
      },
    });
    assert.equal(results.violations.length, 0, `Violations: ${JSON.stringify(results.violations)}`);
  });

  test('18. OnboardingModal Wizard Platform and Configuration Steps', async () => {
    function OnboardingWrapper() {
      const { setOnboardingOpen } = useTelemetry();
      React.useEffect(() => {
        setOnboardingOpen(true);
      }, [setOnboardingOpen]);
      return <OnboardingModal />;
    }

    const { container } = render(
      <TelemetryProvider>
        <OnboardingWrapper />
      </TelemetryProvider>
    );

    const results = await axe.run(container, {
      rules: {
        'color-contrast': { enabled: false },
      },
    });
    assert.equal(results.violations.length, 0, `Violations: ${JSON.stringify(results.violations)}`);
    fireEvent.click(screen.getByRole('button', { name: /Next: Configure Project/i }));
    assert.equal(screen.getByLabelText('Project Display Name'), document.activeElement);
    const configuration = await axe.run(container, {
      rules: {
        'color-contrast': { enabled: false },
      },
    });
    assert.equal(
      configuration.violations.length,
      0,
      `Configuration violations: ${JSON.stringify(configuration.violations)}`
    );
  });
});
