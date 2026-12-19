import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertIcon } from './Icons';

interface State {
  hasError: boolean;
}
/** Catches render errors so a broken page never blanks the whole store. */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Keep logs useful without leaking user data.
    console.error('ShopZone UI error:', error.message, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="container-x flex min-h-[60vh] flex-col items-center justify-center py-16 text-center" role="alert">
          <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-danger/10 text-danger">
            <AlertIcon className="h-7 w-7" />
          </div>
          <h1 className="font-display text-2xl font-bold text-ink">Something went wrong on this page</h1>
          <p className="mt-2 max-w-md text-sm text-muted">
            An unexpected error interrupted this view. Your cart and account are safe — try reloading or head back to the homepage.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button type="button" className="btn-primary" onClick={() => window.location.reload()}>
              Reload page
            </button>
            <a href="/" className="btn-outline">
              Go to homepage
            </a>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
