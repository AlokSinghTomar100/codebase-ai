import { Link } from 'react-router-dom';

export default function ClosingCta() {
  return (
    <section className="relative border-t border-border-subtle">
      <div
        className="absolute inset-0 opacity-[0.06] pointer-events-none"
        style={{
          backgroundImage:
            'linear-gradient(to right, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)',
          backgroundSize: '80px 80px',
        }}
      />
      <div className="relative max-w-7xl mx-auto px-6 py-28 grid grid-cols-1 md:grid-cols-2 gap-12 items-center">
        <div className="flex justify-center md:justify-end pr-4">
          <div
            className="w-[320px] h-[320px] opacity-40"
            style={{
              backgroundImage: 'radial-gradient(#5b6270 1px, transparent 1.5px)',
              backgroundSize: '8px 8px',
              maskImage:
                'radial-gradient(ellipse at center, black 30%, transparent 70%)',
              WebkitMaskImage:
                'radial-gradient(ellipse at center, black 30%, transparent 70%)',
            }}
          />
        </div>

        <div>
          <h2 className="text-5xl md:text-6xl font-semibold tracking-tight leading-[1.05]">
            Unblock your organization.
            <br />
            Ship faster.
          </h2>
          <p className="mt-6 text-lg text-text-muted max-w-lg">
            With Codebase Lens, the code understanding platform for any codebase.
          </p>
          <div className="mt-8">
            <Link
              to="/projects"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-md bg-white text-bg-deep text-[15px] font-semibold hover:bg-text-muted/90 transition shadow-lg"
            >
              Start Chat
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
