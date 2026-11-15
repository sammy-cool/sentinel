/**
 * Next.js Server Lifecycle Instrumentation Hook
 * Pins native C++ binary in the primary Node.js process to eliminate worker isolate SIGSEGV.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    try {
      await import('better-sqlite3');
    } catch {
      // In non-Node runtime or test runners, silently skip
    }
  }
}
