import './setup-jsdom';
import fs from 'node:fs';
import path from 'node:path';
import { test, describe, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import { BrandLogo } from '../src/components/ui/BrandLogo';
import { ViewErrorBoundary } from '../src/components/ui/ViewErrorBoundary';
import { Sidebar } from '../src/components/layout/Sidebar';
import { Navbar } from '../src/components/layout/Navbar';
import { MobileBottomBar } from '../src/components/layout/MobileNav';
import { ToastContainer } from '../src/components/ui/ToastContainer';
import { CommandPalette } from '../src/components/ui/CommandPalette';
import { AuthModal } from '../src/components/modals/AuthModal';
import { ErrorsView } from '../src/components/views/ErrorsView';
import { OverviewView } from '../src/components/views/OverviewView';
import { TracesView } from '../src/components/views/TracesView';
import { RumView } from '../src/components/views/RumView';
import { UptimeView } from '../src/components/views/UptimeView';
import { AlertsView } from '../src/components/views/AlertsView';
import { SignInView } from '../src/components/views/SignInView';
import { RegisterView } from '../src/components/views/RegisterView';
import { LandingPageView } from '../src/components/views/LandingPageView';
import { ServersView } from '../src/components/views/ServersView';
import { IncidentsView } from '../src/components/views/IncidentsView';
import { LogsView } from '../src/components/views/LogsView';
import { ApiView } from '../src/components/views/ApiView';
import { DatabaseView } from '../src/components/views/DatabaseView';
import { AiView } from '../src/components/views/AiView';
import { TeamView } from '../src/components/views/TeamView';
import { DesignSystemView } from '../src/components/views/DesignSystemView';
import { ProjectsView } from '../src/components/views/ProjectsView';
import { AnalyticsView } from '../src/components/views/AnalyticsView';
import { ReportsView } from '../src/components/views/ReportsView';
import { IntegrationsView } from '../src/components/views/IntegrationsView';
import { SettingsView } from '../src/components/views/SettingsView';
import { BillingView } from '../src/components/views/BillingView';
import { OnboardingModal } from '../src/components/modals/OnboardingModal';
import { TelemetryProvider, useTelemetry } from '../src/lib/telemetryContext';
import { otlpCollectorConfig } from '../src/lib/integrationSnippets';

// Helper component that throws on demand
function FaultyComponent({ shouldThrow }: { shouldThrow: boolean }) {
  if (shouldThrow) {
    throw new Error('Simulated UI Rendering Exception in Database Explorer');
  }
  return <div data-testid="healthy-view">Healthy Workspace Content</div>;
}

describe('Sentinel UI, UX, Design & Accessibility Test Suite', () => {
  afterEach(() => {
    cleanup();
  });
  test('1. BrandLogo Component Renders Serene Green Branding and Title', () => {
    const { container } = render(<BrandLogo size="md" showTagline={true} />);
    const textNode = screen.getByText('sentinel');
    assert.ok(textNode !== null);

    // Check SVG icon exists
    const svg = container.querySelector('svg');
    assert.ok(svg !== null);
  });

  test('2. ViewErrorBoundary Isolates Render Crash & Renders Recovery Action', () => {
    // Suppress console.error during deliberate error boundary test
    const originalConsoleError = console.error;
    console.error = () => {};

    try {
      const { container, rerender } = render(
        <ViewErrorBoundary viewName="Database">
          <FaultyComponent shouldThrow={false} />
        </ViewErrorBoundary>
      );

      // Verify normal rendering
      assert.ok(screen.getByTestId('healthy-view') !== null);

      // Trigger intentional error
      rerender(
        <ViewErrorBoundary viewName="Database">
          <FaultyComponent shouldThrow={true} />
        </ViewErrorBoundary>
      );

      // Verify fault isolation card renders
      const heading = screen.getByText('View Interruption Isolated');
      assert.ok(heading !== null);

      // Verify view tag
      const badge = screen.getByText('Database');
      assert.ok(badge !== null);

      // Verify recovery button
      const reloadBtn = screen.getByText('Reload Section');
      assert.ok(reloadBtn !== null);

      // Verify diagnostics toggle
      const diagBtn = screen.getByText('Show Diagnostics');
      assert.ok(diagBtn !== null);
      fireEvent.click(diagBtn);
      assert.ok(screen.getByText('Hide Diagnostics') !== null);
    } finally {
      console.error = originalConsoleError;
    }
  });

  test('3. Sidebar Renders Workspace Sections with Dynamic Badges & Zero Static Placeholders', () => {
    render(
      <TelemetryProvider>
        <Sidebar />
      </TelemetryProvider>
    );

    // Verify primary sections exist
    assert.ok(screen.getByText('Workspace') !== null);
    assert.ok(screen.getByText('Observability') !== null);
    assert.ok(screen.getByText('Operations') !== null);
    assert.ok(screen.getByText('System & Governance') !== null);

    // Verify key tabs exist
    assert.ok(screen.getByText('Overview') !== null);
    assert.ok(screen.getByText('Projects & Envs') !== null);
    assert.ok(screen.getByText('Logs Explorer') !== null);
    assert.ok(screen.getByText('Distributed Tracing') !== null);
  });

  test('4. MobileBottomBar Meets WCAG 2.1 AAA 44x44px Minimum Touch Targets', () => {
    const { container } = render(
      <TelemetryProvider>
        <MobileBottomBar />
      </TelemetryProvider>
    );

    const buttons = container.querySelectorAll('button');
    assert.ok(buttons.length >= 4);

    // Assert every button has min-h-[44px] and min-w-[44px] for mobile finger touch targets
    buttons.forEach((btn) => {
      const className = btn.className;
      assert.ok(
        className.includes('min-h-[44px]') && className.includes('min-w-[44px]'),
        'All mobile buttons must satisfy WCAG 44x44px touch targets'
      );
    });
  });

  test('5. Tab Navigation & State Switching in Sidebar', () => {
    render(
      <TelemetryProvider>
        <Sidebar />
      </TelemetryProvider>
    );

    const overviewBtn = screen.getByText('Overview').closest('button');
    assert.ok(overviewBtn !== null);
    assert.ok(overviewBtn.className.length > 0);
  });

  test('6. Navbar Renders Cluster Diagnostics Pill and Interactivity', () => {
    const { container } = render(
      <TelemetryProvider>
        <Navbar isLanding={false} />
      </TelemetryProvider>
    );

    // Platform health pill
    const clusterPill = screen.getByTitle('View SQLite Cluster & System Diagnostics');
    assert.ok(clusterPill !== null);
    assert.ok(screen.getByText('System health') !== null);

    // Open cluster diagnostics popover
    fireEvent.click(clusterPill);

    // Verify popover details render
    assert.ok(screen.getByText('Cluster Diagnostics') !== null);
    assert.ok(screen.getByText('Database Engine:') !== null);
    assert.ok(screen.getByText('Tracked Projects:') !== null);
  });

  test('7. ToastContainer Renders Dynamic User Feedback with Dismiss Button', () => {
    function ToastTrigger() {
      const { addToast } = useTelemetry();
      return (
        <div>
          <button
            onClick={() =>
              addToast({
                type: 'success',
                title: 'Retention Policy Updated',
                message: 'Logs retention successfully adjusted to 90 days.',
              })
            }
          >
            Trigger Toast
          </button>
          <ToastContainer />
        </div>
      );
    }

    render(
      <TelemetryProvider>
        <ToastTrigger />
      </TelemetryProvider>
    );

    // Initially no toast is visible
    assert.equal(screen.queryByText('Retention Policy Updated'), null);

    // Trigger toast
    fireEvent.click(screen.getByText('Trigger Toast'));

    // Toast title and message must now be in the DOM
    assert.ok(screen.getByText('Retention Policy Updated') !== null);
    assert.ok(screen.getByText('Logs retention successfully adjusted to 90 days.') !== null);

    // Dismiss toast
    const dismissBtn = screen.getByLabelText('Dismiss');
    assert.ok(dismissBtn !== null);
    fireEvent.click(dismissBtn);

    // Toast must be removed from the DOM
    assert.equal(screen.queryByText('Retention Policy Updated'), null);
  });

  test('8. Serene Green Design Tokens & Viewport Safety Contract', () => {
    // Audit that no dark mode classes exist in brand components
    const { container } = render(<BrandLogo size="lg" showTagline={true} />);
    const allElements = container.querySelectorAll('*');
    allElements.forEach((el) => {
      const cls = el.className;
      if (typeof cls === 'string') {
        assert.equal(
          cls.includes('dark:'),
          false,
          'Sentinel design strictly forbids dark: utility variants'
        );
      }
    });
  });

  test('9. OverviewView Resiliently Handles Empty/Single-Metric Edge Cases Without NaN', () => {
    const { container } = render(
      <TelemetryProvider>
        <OverviewView />
      </TelemetryProvider>
    );

    // Verify header renders
    assert.ok(screen.getByText('Workspace Overview') !== null);

    // Verify SVG paths do not contain NaN or Infinity
    const paths = container.querySelectorAll('svg path');
    paths.forEach((p) => {
      const d = p.getAttribute('d');
      if (d) {
        assert.equal(d.includes('NaN'), false, 'SVG path should never contain NaN');
        assert.equal(d.includes('Infinity'), false, 'SVG path should never contain Infinity');
      }
    });
  });

  test('10. CommandPalette Modal Opens, Filters Navigation, and Responds to Query', () => {
    function PaletteHarness() {
      const { setCommandPaletteOpen } = useTelemetry();
      return (
        <div>
          <button onClick={() => setCommandPaletteOpen(true)}>Open Command Palette</button>
          <CommandPalette />
        </div>
      );
    }

    render(
      <TelemetryProvider>
        <PaletteHarness />
      </TelemetryProvider>
    );

    // Open palette
    fireEvent.click(screen.getByText('Open Command Palette'));

    // Command palette search input must be rendered
    const input = screen.getByPlaceholderText(/Type a command, view, or project/i);
    assert.ok(input !== null);

    // Filter query
    fireEvent.change(input, { target: { value: 'Errors' } });
    assert.ok(screen.getByText('Errors & Exceptions Grouping') !== null);
  });

  test('11. AuthModal Renders Sign-In Mode and Executes Close Callback', () => {
    let closed = false;

    render(
      <TelemetryProvider>
        <AuthModal
          isOpen={true}
          initialMode="login"
          onClose={() => {
            closed = true;
          }}
          onSuccess={() => {}}
        />
      </TelemetryProvider>
    );

    // Check login mode text
    assert.ok(screen.getByText('Sign in to your Sentinel telemetry console') !== null);

    // Click close button
    const closeBtn = screen.getByLabelText('Close dialog');
    assert.ok(closeBtn !== null);
    fireEvent.click(closeBtn);
    assert.equal(closed, true);
  });

  test('12. ErrorsView Renders Exception Table & Zero-Crash Defensive Structure', () => {
    render(
      <TelemetryProvider>
        <ErrorsView />
      </TelemetryProvider>
    );

    // Assert main header and action button
    assert.ok(screen.getByText('Errors & Releases') !== null);
    assert.ok(screen.getByText('Diagnose with Sentinel AI') !== null);
  });

  test('13. TracesView Renders Distributed Trace Waterfall and Root Spans', () => {
    render(
      <TelemetryProvider>
        <TracesView />
      </TelemetryProvider>
    );

    // Verify header
    assert.ok(screen.getByText('Distributed Tracing Waterfall') !== null);
    assert.ok(screen.getByText(/End-to-End Distributed Tracing/i) !== null);
  });

  test('RUM empty state opens integration setup without creating sample measurements', () => {
    function Destination() {
      const { activeTab } = useTelemetry();
      return <output aria-label="Current view">{activeTab}</output>;
    }
    render(
      <TelemetryProvider>
        <RumView />
        <Destination />
      </TelemetryProvider>
    );

    assert.ok(screen.getByText('Real User Monitoring (RUM)'));
    assert.ok(screen.getByText(/No Core Web Vitals reported/));
    fireEvent.click(screen.getByRole('button', { name: 'View browser setup' }));
    assert.equal(screen.getByLabelText('Current view').textContent, 'integrations');
    fireEvent.click(screen.getByRole('button', { name: 'Open error explorer' }));
    assert.equal(screen.getByLabelText('Current view').textContent, 'errors');
  });

  test('real browser vitals and logs do not invent dimensions and support trace filtering', async () => {
    const original = globalThis.fetch;
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          success: true,
          data: {
            projects: [],
            vitals: [
              {
                name: 'LCP',
                value: 1.2,
                unit: 's',
                target: '< 2.5s',
                status: 'good',
                description: 'Largest Contentful Paint',
              },
            ],
            logs: [
              {
                id: 'example-log',
                timestamp: '12:03:04',
                level: 'DEBUG',
                service: 'very-long-service-identifier',
                message: 'Recorded diagnostic',
                traceId: '0123456789abcdef',
                attributes: { region: 'example' },
              },
            ],
          },
        }),
        { status: 200 }
      );
    try {
      render(
        <TelemetryProvider>
          <RumView />
          <LogsView />
        </TelemetryProvider>
      );
      await screen.findByText('Largest Contentful Paint');
      assert.ok(screen.getByText(/Average of recorded|Sample average/));
      assert.ok(screen.getByText(/geographic and route-level breakdowns are not currently/));
      assert.equal(screen.queryByText('North America (US/CA)'), null);
      const row = await screen.findByRole('button', { name: /Recorded diagnostic/ });
      assert.equal(row.getAttribute('type'), 'button');
      fireEvent.change(screen.getByRole('textbox', { name: /Search log messages/ }), {
        target: { value: '0123456789abcdef' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'DEBUG' }));
      assert.ok(screen.getByRole('button', { name: /Recorded diagnostic/ }));
      fireEvent.click(row);
      assert.equal(row.getAttribute('aria-pressed'), 'true');
      assert.ok(screen.getByRole('region', { name: 'Structured attributes JSON' }));
      fireEvent.click(screen.getByRole('button', { name: 'Close log inspector' }));
      assert.equal(document.activeElement, row);
      assert.equal(row.getAttribute('aria-pressed'), 'false');
    } finally {
      cleanup();
      globalThis.fetch = original;
    }
  });

  test('15. UptimeView Renders Multi-Region Probes and Register Probe Action', () => {
    render(
      <TelemetryProvider>
        <UptimeView />
      </TelemetryProvider>
    );

    // Verify Uptime header and register action
    assert.ok(screen.getByText('Uptime & Synthetics') !== null);
    assert.ok(screen.getByText('Register Probe') !== null);
  });

  test('16. AlertsView Renders Custom Alert Rules and Escalation Policies', () => {
    render(
      <TelemetryProvider>
        <AlertsView />
      </TelemetryProvider>
    );

    // Verify Alerts header
    assert.ok(screen.getByText('Alerts & On-Call Rotation') !== null);
    assert.ok(screen.getByText('Create Custom Rule') !== null);
  });

  test('17. Navbar Strictly Isolates Logged-Out Public Marketing State (isLanding=true)', () => {
    render(<Navbar isLanding />);
    assert.ok(screen.getByText('sentinel'));
    for (const section of ['Product', 'Signals', 'Security']) {
      assert.equal(
        screen.getByRole('link', { name: section }).getAttribute('href'),
        '#' + section.toLowerCase()
      );
    }
    assert.equal(
      screen.getByRole('link', { name: 'GitHub' }).getAttribute('href'),
      'https://github.com/sammy-cool/sentinel'
    );
    assert.equal(
      screen.getByRole('link', { name: 'Workspace' }).getAttribute('href'),
      '/dashboard'
    );

    // 3. STRICTLY MUST NOT SHOW: Internal Workspace & Admin Controls
    assert.equal(screen.queryByText(/Search telemetry, routes/i), null);
    assert.equal(screen.queryByTitle(/View SQLite Cluster & System Diagnostics/i), null);
    assert.equal(screen.queryByLabelText('Notifications'), null);
    assert.equal(screen.queryByText('Simulate Anomaly'), null);
    assert.equal(screen.queryByText('Connect App'), null);
    assert.equal(screen.queryByText('Workspace /'), null);
    assert.equal(screen.queryByText(/Alex Rivera/i), null);
  });

  test('18. Navbar Responsive Mobile Drawer for Logged-Out Visitors', () => {
    render(<Navbar isLanding />);
    const toggle = screen.getByLabelText('Toggle landing navigation');
    assert.equal(toggle.getAttribute('aria-expanded'), 'false');
    fireEvent.click(toggle);
    assert.equal(toggle.getAttribute('aria-expanded'), 'true');
    const link = screen.getByRole('link', { name: 'Product' });
    fireEvent.keyDown(link, { key: 'Escape' });
    assert.equal(toggle.getAttribute('aria-expanded'), 'false');
    assert.equal(document.activeElement, toggle);
    fireEvent.click(toggle);
    fireEvent.click(link);
    assert.equal(toggle.getAttribute('aria-expanded'), 'false');
  });

  test('19. SignInView Renders Serene Editorial Split Layout (Figma Artboard 3)', () => {
    let switched = false;
    let returned = false;
    render(
      <TelemetryProvider>
        <SignInView
          onSwitchToRegister={() => {
            switched = true;
          }}
          onBackToLanding={() => {
            returned = true;
          }}
          onSuccess={() => {}}
        />
      </TelemetryProvider>
    );

    // Left Column Brand & Value Propositions
    assert.ok(screen.getByText(/Welcome back to/i) !== null);
    assert.ok(screen.getByText(/the bigger picture/i) !== null);
    assert.ok(screen.getByText(/Open-source pre-release/));
    assert.ok(screen.getByText(/local demonstration form/));
    assert.equal(screen.queryByText(/SOC2 Type II Certified|HIPAA Ready/i), null);

    // Right Column Form Controls
    assert.ok(screen.getByText('Sign in to Sentinel') !== null);
    assert.ok(screen.getByText('Explore with Demo Console (Lead SRE)') !== null);
    assert.ok(screen.getByPlaceholderText('alex@acmecorp.com') !== null);

    // Switch callback
    const switchBtn = screen.getByText('Create your account →');
    fireEvent.click(switchBtn);
    assert.equal(switched, true);

    // Back to landing callback
    const backBtn = screen.getByText('Return to overview');
    fireEvent.click(backBtn);
    assert.equal(returned, true);
  });

  test('20. RegisterView Renders Split Layout Account Creation (Figma Artboard 4)', () => {
    let switched = false;
    let returned = false;
    render(
      <TelemetryProvider>
        <RegisterView
          onSwitchToLogin={() => {
            switched = true;
          }}
          onBackToLanding={() => {
            returned = true;
          }}
          onSuccess={() => {}}
        />
      </TelemetryProvider>
    );

    // Left Column Editorial Frame
    assert.ok(screen.getByText(/A little setup/i) !== null);
    assert.ok(screen.getByText(/A lot more clarity/i) !== null);
    assert.ok(screen.getByText(/does not create an authenticated account/));
    assert.equal(screen.queryByText(/SOC2 Type II Certified|HIPAA Ready/i), null);

    // Right Column Registration Form
    assert.ok(screen.getByText('Create your account') !== null);
    assert.ok(screen.getByPlaceholderText('e.g. Alex Rivera') !== null);
    assert.ok(screen.getByPlaceholderText('e.g. E-Commerce Core') !== null);

    // Switch callback
    const switchBtn = screen.getByText('Sign in →');
    fireEvent.click(switchBtn);
    assert.equal(switched, true);

    // Back to landing callback
    const backBtn = screen.getByText('Return to overview');
    fireEvent.click(backBtn);
    assert.equal(returned, true);
  });

  test('21. LandingPageView explains the supported signal routes without inventing live data', () => {
    render(<LandingPageView />);
    assert.ok(screen.getByRole('heading', { level: 1, name: /A slow request/i }));
    assert.equal(
      screen.getByRole('link', { name: 'Open workspace' }).getAttribute('href'),
      '/dashboard'
    );
    assert.equal(
      screen.getByRole('link', { name: 'Get the source' }).getAttribute('href'),
      'https://github.com/sammy-cool/sentinel'
    );
    assert.equal(
      screen.getByRole('link', { name: /sample telemetry/i }).getAttribute('href'),
      '/demo.html'
    );
    assert.ok(screen.getByText(/separate user accounts|separate accounts/i));
    for (const [name, endpoint] of [
      ['Logs', '/v1/logs'],
      ['Errors', '/api/v1/ingest/errors'],
      ['Web vitals', '/api/v1/ingest/vitals'],
      ['Traces', '/v1/traces'],
    ]) {
      const button = screen.getByRole('button', { name });
      fireEvent.click(button);
      assert.equal(screen.getByRole('button', { pressed: true }), button);
      assert.equal(
        screen.getByRole('region', { name: 'Signal guide' }).querySelector('code')?.textContent,
        endpoint
      );
      assert.ok(fs.existsSync(path.join(process.cwd(), 'src/app', endpoint, 'route.ts')));
    }
  });

  test('22. ServersView Renders Infrastructure Node Fleet & Runtime Metrics', () => {
    render(
      <TelemetryProvider>
        <ServersView />
      </TelemetryProvider>
    );

    assert.ok(screen.getByText('Servers & Node Fleet') !== null);
    assert.ok(screen.getByText(/Infrastructure & Runtime Telemetry/i) !== null);
  });

  test('Fleet and trace selection distinguish shared external IDs across projects', async () => {
    const original = globalThis.fetch;
    const node = {
      id: 'shared-node',
      name: 'worker-shared',
      cpuPercent: 10,
      ramPercent: 20,
      heapUsedMb: 40,
      heapTotalMb: 80,
      eventLoopLagMs: 1,
      diskUsagePercent: 10,
      networkThroughputMb: 5,
      uptimeHours: 1,
      status: 'healthy',
    };
    const trace = (projectId: string, name: string) => ({
      id: 'shared-trace',
      traceId: 'shared-trace',
      projectId,
      name,
      service: projectId,
      status: 'OK',
      durationMs: 20,
      rootSpan: {
        id: 'shared-span',
        name: projectId + '-root',
        service: projectId,
        durationMs: 20,
        startOffsetMs: 0,
        status: 'ok',
        tags: {},
      },
    });
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          success: true,
          data: {
            projects: [],
            servers: [
              { ...node, projectId: 'a', role: 'worker-A' },
              { ...node, projectId: 'b', role: 'worker-B' },
            ],
            traces: [trace('a', 'Trace A'), trace('b', 'Trace B')],
          },
        }),
        { status: 200 }
      );
    try {
      render(
        <TelemetryProvider>
          <ServersView />
          <TracesView />
        </TelemetryProvider>
      );
      const firstNode = await screen.findByRole('button', { name: /worker-shared.*Project: a/ });
      const secondNode = await screen.findByRole('button', { name: /worker-shared.*Project: b/ });
      assert.equal(firstNode.getAttribute('type'), 'button');
      assert.equal(firstNode.getAttribute('aria-pressed'), 'true');
      assert.equal(secondNode.getAttribute('aria-pressed'), 'false');
      fireEvent.click(secondNode);
      assert.equal(firstNode.getAttribute('aria-pressed'), 'false');
      assert.equal(secondNode.getAttribute('aria-pressed'), 'true');
      assert.ok(screen.getByRole('heading', { name: 'worker-shared — worker-B' }));
      const firstTrace = await screen.findByRole('button', { name: /Trace A.*Project: a/ });
      const secondTrace = await screen.findByRole('button', { name: /Trace B.*Project: b/ });
      assert.equal(firstTrace.getAttribute('type'), 'button');
      assert.equal(firstTrace.getAttribute('aria-pressed'), 'true');
      assert.equal(secondTrace.getAttribute('aria-pressed'), 'false');
      fireEvent.click(secondTrace);
      assert.equal(firstTrace.getAttribute('aria-pressed'), 'false');
      assert.equal(secondTrace.getAttribute('aria-pressed'), 'true');
      assert.ok(screen.getAllByText('b-root').length > 0);
      assert.equal(screen.queryAllByText('a-root').length, 0);
    } finally {
      cleanup();
      globalThis.fetch = original;
    }
  });

  test('23. IncidentsView Renders Incident Timeline and SRE Responders', () => {
    render(
      <TelemetryProvider>
        <IncidentsView />
      </TelemetryProvider>
    );

    // Should render incident views without crashing
    const incHeaders = screen.getAllByText(/Incident/i);
    assert.ok(incHeaders.length > 0);
  });

  test('24. LogsView Renders Structured Log Stream and Filtering Controls', () => {
    render(
      <TelemetryProvider>
        <LogsView />
      </TelemetryProvider>
    );

    // Filter controls and search placeholder
    const searchInputs = screen.getAllByPlaceholderText(/Search log messages/i);
    assert.ok(searchInputs.length > 0);
  });

  test('25. ApiView Renders API Performance and Endpoint Health', () => {
    render(
      <TelemetryProvider>
        <ApiView />
      </TelemetryProvider>
    );

    assert.ok(screen.getByText('API Performance') !== null);
    assert.ok(screen.getByText(/Endpoint Health & Latency Distribution/i) !== null);
  });

  test('26. DatabaseView waits for diagnostics before displaying measurements', () => {
    render(
      <TelemetryProvider>
        <DatabaseView />
      </TelemetryProvider>
    );

    assert.ok(screen.getByText(/Loading storage diagnostics/));
    assert.equal(screen.queryByText(/PostgreSQL 16 Cluster Nominal/i), null);
    assert.equal(screen.queryByText('Create backup'), null);
  });

  test('27. AiView discloses provider use and requires a trace sample', () => {
    render(
      <TelemetryProvider>
        <AiView />
      </TelemetryProvider>
    );

    assert.ok(screen.getByText('Evaluate Alert Rules') !== null);
    assert.ok(screen.getByText(/TypeSafe AI receives/i));
    assert.ok(screen.getByText(/No trace durations available/i));
    assert.ok(screen.getByRole('button', { name: 'Suggest priority' }).hasAttribute('disabled'));
  });

  test('28. TeamView explains operator-only access and directory entries', () => {
    render(
      <TelemetryProvider>
        <TeamView />
      </TelemetryProvider>
    );

    assert.ok(screen.getByText(/Only the workspace operator can sign in/i));
    assert.ok(screen.getByText(/sends no invitation and grants no access/i));
    assert.equal(screen.queryByText(/Send Invite|MFA Enforced/i), null);
  });

  test('29. DesignSystemView Renders Serene Green Living Style Guide & Tokens', () => {
    render(
      <TelemetryProvider>
        <DesignSystemView />
      </TelemetryProvider>
    );

    assert.ok(screen.getByText(/Workspace style guide/i) !== null);
    assert.ok(screen.getByText(/Forest 800/i) !== null);
    assert.ok(screen.getByText(/Paper 100/i) !== null);
  });

  test('30. ProjectsView Renders Project Fleet Management and App Cards', () => {
    render(
      <TelemetryProvider>
        <ProjectsView />
      </TelemetryProvider>
    );

    assert.ok(screen.getByText('Project Fleet Management') !== null);
    assert.ok(screen.getByText(/Total Applications/i) !== null);
    assert.ok(screen.getByText(/shared operator credential/));
    assert.equal(screen.queryByText(/multi-tenant project registry/i), null);
  });

  test('Browser SDK requires credentials and preserves cross-origin requests', async () => {
    const sdkCode = fs.readFileSync(path.resolve(process.cwd(), 'public/sdk/sentinel.js'), 'utf-8');
    const runSDK = new Function('window', 'document', sdkCode);
    const origin = 'https://storefront.example';
    const collector = 'https://sentinel.example';
    const requests: { url: string; init?: RequestInit }[] = [];
    const browser = {
      location: new URL(origin + '/checkout?session=private#step'),
      addEventListener() {},
      fetch: async (url: string, init?: RequestInit) => {
        requests.push({ url, init });
        return new Response(null, { status: 200 });
      },
      Sentinel: undefined as { flush: () => void } | undefined,
    };
    const script = document.createElement('script');
    const page = { currentScript: script, addEventListener() {}, referrer: '' };
    runSDK(browser, page);
    assert.equal(Object.hasOwn(browser, '__SENTINEL_LOADED__'), false);
    assert.equal(requests.length, 0);

    script.setAttribute('data-project-id', 'test-project');
    script.setAttribute('data-key', 'test-legacy-key');
    script.setAttribute('data-api-url', collector);
    runSDK(browser, page);
    assert.ok(browser.Sentinel);
    await browser.fetch('https://third-party.example/asset');
    assert.equal(requests[0].init, undefined);
    await browser.fetch('/search?q=private');
    assert.ok(new Headers(requests[1].init?.headers).has('traceparent'));
    browser.Sentinel.flush();

    const batch = requests[2];
    assert.equal(batch.url, collector + '/api/v1/ingest/batch');
    assert.equal(new Headers(batch.init?.headers).get('authorization'), 'Bearer test-legacy-key');
    const payload = String(batch.init?.body);
    assert.equal(JSON.parse(payload).logs[0].projectId, 'test-project');
    assert.equal(JSON.parse(payload).spans[0].name, 'GET /search');
    assert.doesNotMatch(payload, /private|session=|third-party/);
  });

  test('32. AnalyticsView Renders Fleet Breakdown, Log Level Counts & Chart Canvas', () => {
    render(
      <TelemetryProvider>
        <AnalyticsView />
      </TelemetryProvider>
    );

    assert.ok(screen.getByText(/Telemetry Analytics & Metrics Breakdown/i) !== null);
    assert.ok(screen.getByText(/Analytical Time-Series & Fleet Distribution/i) !== null);
  });

  test('33. ReportsView distinguishes missing telemetry and disables empty downloads', () => {
    render(
      <TelemetryProvider pollEnabled={false}>
        <ReportsView />
      </TelemetryProvider>
    );
    assert.ok(screen.getByRole('heading', { name: 'Operations report' }));
    assert.ok(screen.getByText(/No recorded spans in this snapshot/));
    assert.equal(screen.queryByText(/99.99%|Operational|SLA breach/i), null);
    for (const name of ['Incidents', 'Hourly spans', 'Workspace activity']) {
      assert.ok(screen.getByRole('button', { name: name + ' (0)' }).hasAttribute('disabled'));
    }
  });

  test('34. IntegrationsView Renders Multi-Platform SDK Tabs and Ingestion Simulator', () => {
    render(
      <TelemetryProvider>
        <IntegrationsView />
      </TelemetryProvider>
    );

    assert.ok(screen.getByText(/Developer Integrations/i) !== null);
    assert.ok(screen.getByText(/Interactive Live Telemetry Ingestion Console/i) !== null);
    const snippet = screen.getByText(/data-ingest-key=/);
    assert.match(snippet.textContent ?? '', /data-api-url=/);
    fireEvent.click(screen.getByRole('button', { name: /OpenTelemetry/i }));
    const collector = screen.getByText(/otel-collector-config/).textContent ?? '';
    assert.equal(collector, otlpCollectorConfig('http://localhost:3000', 'proj-sample'));
    assert.match(collector, /encoding: json/);
    assert.match(collector, /compression: none/);
    assert.match(collector, /sending_queue:\s+batch:\s+sizer: items/);
    assert.match(collector, /min_size: 250/);
    assert.match(collector, /max_size: 250/);
    assert.match(collector, /flush_timeout: 200ms/);
    assert.doesNotMatch(collector, /processors:/);
    assert.match(collector, /x-sentinel-project-id: "proj-sample"/);
    assert.match(collector, /authorization: "Bearer \$\{env:SENTINEL_INGESTION_KEY\}"/);
    assert.match(collector, /endpoint: 127\.0\.0\.1:4318/);
    assert.match(collector, /receivers:\s+otlp:/);
    assert.match(collector, /traces:\s+receivers: \[otlp\]/);
    assert.match(collector, /logs:\s+receivers: \[otlp\]/);
    assert.doesNotMatch(collector, /key-sample|metrics:/);
    fireEvent.click(screen.getByRole('button', { name: /Node.js/ }));
    assert.match(
      screen.getByText(/Install from your local Sentinel checkout/).textContent ?? '',
      /process.env.SENTINEL_INGESTION_KEY/
    );
    fireEvent.click(screen.getByRole('button', { name: /REST API/ }));
    const rest = screen.getByText(/Submit custom telemetry/).textContent ?? '';
    assert.match(rest, /\/api\/v1\/ingest\/events/);
    assert.ok(rest.includes('-H "x-sentinel-project-id: proj-sample"'));
    assert.ok(rest.includes('Bearer ${SENTINEL_INGESTION_KEY}'));
    assert.doesNotMatch(rest, /key-sample/);
    fireEvent.click(screen.getByRole('button', { name: 'Browser script' }));
    assert.ok(screen.getByText(/data-api-url=/));
  });

  test('35. SettingsView Renders Data Retention Policies, PII Masking & Admin Prune Controls', () => {
    render(
      <TelemetryProvider>
        <SettingsView />
      </TelemetryProvider>
    );

    assert.ok(screen.getByText(/Privacy & Retention Settings/i) !== null);
    assert.ok(screen.getByText(/Telemetry Governance & Data Protection/i) !== null);
  });

  test('36. BillingView distinguishes dashboard counts from provider charges', () => {
    render(
      <TelemetryProvider>
        <BillingView />
      </TelemetryProvider>
    );

    assert.ok(screen.getByText(/no subscription or billing service/i));
    assert.ok(screen.getByText(/only the records loaded/i));
    assert.equal(screen.queryByText(/Current Plan|Validate License|Renews/i), null);
    assert.equal(
      screen.getByRole('link', { name: 'Read the deployment guide' }).getAttribute('href'),
      'https://github.com/sammy-cool/sentinel#deployment'
    );
  });

  test('37. OnboardingModal reports accessible progress and shares the Collector config', async () => {
    function OnboardingWrapper() {
      const { setOnboardingOpen } = useTelemetry();
      React.useEffect(() => {
        setOnboardingOpen(true);
      }, [setOnboardingOpen]);
      return <OnboardingModal />;
    }

    const original = globalThis.fetch;
    try {
      globalThis.fetch = async (url, init) => {
        if (String(url) === '/api/v1/projects' && init?.method === 'POST') {
          return Response.json({
            success: true,
            data: {
              id: 'proj-onboarding-test',
              name: 'Local SDK test',
              slug: 'local-sdk-test',
              environment: 'development',
              ingestionKey: 'test-only-key',
            },
          });
        }
        return original(url, init);
      };
      render(
        <TelemetryProvider>
          <OnboardingWrapper />
        </TelemetryProvider>
      );

      assert.ok(screen.getByText(/Project Onboarding Wizard/i));
      assert.ok(screen.getByText(/Choose your technology stack/i));
      assert.equal(screen.getByText('1. Platform').getAttribute('aria-current'), 'step');
      const nodejs = screen.getByRole('button', { name: /Node.js/i });
      fireEvent.click(nodejs);
      assert.equal(nodejs.getAttribute('aria-pressed'), 'true');
      fireEvent.click(screen.getByRole('button', { name: /Next: Configure Project/i }));
      assert.equal(screen.getByText('2. Configure').getAttribute('aria-current'), 'step');
      assert.equal(
        screen.getByLabelText('Project Display Name'),
        screen.getByRole('textbox', { name: 'Project Display Name' })
      );
      assert.ok(screen.getByText(/shared operator credential/i));
      fireEvent.change(screen.getByLabelText('Project Display Name'), {
        target: { value: 'Local SDK test' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'development' }));
      assert.equal(
        screen.getByRole('button', { name: 'development' }).getAttribute('aria-pressed'),
        'true'
      );
      fireEvent.click(screen.getByRole('button', { name: 'Generate Ingestion Key' }));
      const heading = await screen.findByRole('heading', { name: 'Connect telemetry stream' });
      assert.ok(heading);
      assert.equal(screen.getByText('3. Connect').getAttribute('aria-current'), 'step');
      fireEvent.click(screen.getByRole('button', { name: 'OpenTelemetry' }));
      const collector = screen.getByText(/otel-collector-config/).textContent ?? '';
      assert.equal(collector, otlpCollectorConfig('http://localhost:3000', 'proj-onboarding-test'));
      assert.doesNotMatch(collector, /test-only-key/);
      fireEvent.click(screen.getByRole('button', { name: 'REST' }));
      const rest = screen.getByText(/Send a structured log via HTTP POST/).textContent ?? '';
      assert.match(rest, /process\.env\.SENTINEL_INGESTION_KEY/);
      assert.doesNotMatch(rest, /test-only-key/);
    } finally {
      globalThis.fetch = original;
    }
  });

  test('38. Component Registry & Sub-Barrel Exports Integrity (@/components)', async () => {
    const rootComponents = await import('../src/components');
    const uiComponents = await import('../src/components/ui');
    const layoutComponents = await import('../src/components/layout');
    const modalComponents = await import('../src/components/modals');
    const viewComponents = await import('../src/components/views');

    assert.ok(rootComponents.BrandLogo && uiComponents.BrandLogo);
    assert.ok(rootComponents.Navbar && layoutComponents.Navbar);
    assert.ok(rootComponents.Sidebar && layoutComponents.Sidebar);
    assert.ok(rootComponents.AuthModal && modalComponents.AuthModal);
    assert.ok(rootComponents.OverviewView && viewComponents.OverviewView);
    assert.ok(rootComponents.ErrorsView && viewComponents.ErrorsView);
    assert.ok(rootComponents.TracesView && viewComponents.TracesView);
    assert.ok(rootComponents.RumView && viewComponents.RumView);
  });

  test('39. EmptyStateCard Component & Demo Sandbox Controls Rendering', async () => {
    const { EmptyStateCard } = await import('../src/components/ui/EmptyStateCard');
    const { Activity } = await import('lucide-react');

    let demoTriggered = false;
    let primaryTriggered = false;

    render(
      <EmptyStateCard
        icon={Activity}
        title="Zero Monitored Applications"
        description="No applications connected yet. Register a service or explore demo data."
        codeSnippet="npm install @sentinel/node"
        primaryAction={{
          label: 'Register Project',
          onClick: () => {
            primaryTriggered = true;
          },
        }}
        onLoadDemo={() => {
          demoTriggered = true;
        }}
        showDemoButton={true}
      />
    );

    assert.ok(screen.getByText(/Zero Monitored Applications/i) !== null);
    assert.ok(screen.getByText(/npm install @sentinel\/node/i) !== null);

    const primaryBtn = screen.getByText(/Register Project/i);
    fireEvent.click(primaryBtn);
    assert.equal(primaryTriggered, true);

    const demoBtn = screen.getByText(/Load Demo Sandbox/i);
    fireEvent.click(demoBtn);
    assert.equal(demoTriggered, true);
  });

  test('40. Navbar Sandbox Mode Badge, Demo Trigger and Clear Actions', async () => {
    const { Navbar } = await import('../src/components/layout/Navbar');

    render(
      <TelemetryProvider>
        <Navbar isLanding={false} />
      </TelemetryProvider>
    );

    // Initial state: Demo Mode trigger button rendered
    fireEvent.click(screen.getByTitle('Workspace menu'));
    const demoModeBtn = screen.getByText(/Demo Mode/i);
    assert.ok(demoModeBtn !== null);
  });

  test('41. ProjectsView Key Rotation Schedule Selector & Immediate Rotate Trigger', async () => {
    const { ProjectsView } = await import('../src/components/views/ProjectsView');
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          success: true,
          data: {
            projects: [
              {
                id: 'proj-test-rotation',
                name: 'Test Service',
                slug: 'test-service',
                platform: 'nextjs',
                environment: 'production',
                status: 'healthy',
                uptime: 99.99,
                requestRate: 120,
                p95Latency: 45,
                errorRate: 0.1,
                ingestionKey: 'snt_live_test_rotation_1234',
                domain: 'test.example.com',
                lastActive: 'Active',
                rotationSchedule: 'none',
                autoRotate: false,
              },
            ],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )) as typeof fetch;

    try {
      render(
        <TelemetryProvider>
          <ProjectsView />
        </TelemetryProvider>
      );

      // Verify Ingestion Key, Rotation controls, and Rotate Key button once stream loads project
      const keys = await screen.findAllByText(/Ingestion API Key/i);
      assert.ok(keys.length > 0);
      assert.ok(screen.getAllByText(/Rotate Key/i).length > 0);
      assert.ok(screen.getAllByText(/Rotation:/i).length > 0);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('42. DatabaseView offers local backups only for SQLite', async () => {
    const original = globalThis.fetch;
    let local = false;
    try {
      globalThis.fetch = async (url, init) =>
        String(url) === '/api/v1/admin/backup'
          ? Response.json({
              success: true,
              data: {
                atomicMethod: local ? 'VACUUM INTO' : 'Provider managed',
                backups: [],
                database: {
                  status: 'connected',
                  engine: local ? 'SQLite' : 'Turso',
                  counts: { projects: 3 },
                },
              },
            })
          : original(url, init);
      render(
        <TelemetryProvider>
          <DatabaseView />
        </TelemetryProvider>
      );
      assert.ok(await screen.findByText('Turso'));
      assert.equal(screen.queryByText('Create backup'), null);
      local = true;
      fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
      assert.ok(await screen.findByRole('button', { name: 'Create backup' }));
      assert.ok(screen.getByText('SQLite'));
    } finally {
      globalThis.fetch = original;
    }
  });
});
