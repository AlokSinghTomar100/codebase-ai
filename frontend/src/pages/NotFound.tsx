import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { BrandMark } from '../components/ui/BrandMark';

export default function NotFound() {
  return (
    <section className="relative overflow-hidden min-h-[calc(100vh-64px)] flex items-center">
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
          Error 404
        </div>
        <h1
          className="font-display text-[56px] md:text-[88px] leading-[0.98] font-medium text-text"
          style={{ letterSpacing: '-0.045em' }}
        >
          Lost in the{' '}
          <span className="font-serif italic font-normal">codebase.</span>
        </h1>
        <p className="mt-6 text-[15px] md:text-base text-text-muted max-w-md mx-auto leading-relaxed">
          The page you're looking for doesn't exist — or maybe it was never
          indexed. Head back and we'll get you reoriented.
        </p>
        <div className="mt-10 flex items-center justify-center gap-3">
          <Link to="/">
            <Button variant="primary" iconLeft={<ArrowLeft />}>
              Back home
            </Button>
          </Link>
          <Link to="/projects">
            <Button variant="secondary">Open projects</Button>
          </Link>
        </div>
      </div>
    </section>
  );
}
