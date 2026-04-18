import { Component, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';
import { Button } from './ui/Button';
import { BrandMark } from './ui/BrandMark';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: { componentStack?: string | null }) {
    console.error('[ErrorBoundary]', error, info);
  }

  render() {
    if (!this.state.error) return this.props.children;

    const isDev = import.meta.env.DEV;

    return (
      <section className="relative overflow-hidden min-h-screen flex items-center">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[420px] bg-brand/10 blur-[120px] rounded-full" />
          <div
            className="absolute inset-0 opacity-[0.04]"
            style={{
              backgroundImage:
                'linear-gradient(to right, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)',
              backgroundSize: '64px 64px',
            }}
          />
        </div>

        <div className="relative max-w-2xl mx-auto px-6 py-24 text-center">
          <div className="inline-flex items-center gap-2 text-[12px] font-mono tracking-widest uppercase text-text-dim mb-6">
            <BrandMark className="w-3.5 h-3.5 text-brand" />
            Runtime error
          </div>
          <h1
            className="font-display text-[44px] md:text-[64px] leading-[0.98] font-medium text-text"
            style={{ letterSpacing: '-0.04em' }}
          >
            Something went{' '}
            <span className="font-serif italic font-normal">sideways.</span>
          </h1>
          <p className="mt-5 text-[15px] text-text-muted max-w-md mx-auto leading-relaxed">
            An unexpected error interrupted the app. Reloading usually fixes it.
          </p>

          <div className="mt-8 flex items-center justify-center gap-3">
            <Button
              variant="primary"
              iconLeft={<RefreshCw />}
              onClick={() => window.location.reload()}
            >
              Reload
            </Button>
            <Button
              variant="secondary"
              onClick={() => this.setState({ error: null })}
            >
              Dismiss
            </Button>
          </div>

          {isDev && (
            <details className="mt-10 text-left max-w-2xl mx-auto">
              <summary className="cursor-pointer text-[13px] text-text-dim font-mono uppercase tracking-widest hover:text-text">
                Stack trace (dev only)
              </summary>
              <pre className="mt-3 text-[12px] text-text-muted font-mono bg-surface-2 border border-line rounded-md p-4 overflow-auto whitespace-pre-wrap">
                {this.state.error.stack || this.state.error.message}
              </pre>
            </details>
          )}
        </div>
      </section>
    );
  }
}
