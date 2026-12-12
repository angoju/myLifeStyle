import React from 'react';
import { reportError } from '../services/errorReporter';

// If a screen crashes, show a way back instead of a blank page, and report the crash.
export default class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  declare props: { children: React.ReactNode };
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: unknown, info: React.ErrorInfo) {
    reportError(error instanceof Error ? Object.assign(error, { stack: `${error.stack || ''}\n\nComponent stack:${info.componentStack || ''}` }) : error, 'render');
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-3 bg-slate-50 px-8 text-center dark:bg-dark">
        <p className="text-4xl">😕</p>
        <h1 className="text-lg font-bold text-slate-900 dark:text-white">Something went wrong</h1>
        <p className="max-w-xs text-sm text-slate-500 dark:text-slate-400">Your data is safe on this phone. Reload to continue; we've been told about the problem.</p>
        <button onClick={() => window.location.reload()} className="btn-primary mt-2">Reload the app</button>
      </div>
    );
  }
}
