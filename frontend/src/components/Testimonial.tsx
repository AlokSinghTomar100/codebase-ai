export default function Testimonial() {
  return (
    <section className="relative py-32 overflow-hidden">
      <div
        className="absolute inset-0 opacity-[0.06] pointer-events-none"
        style={{
          backgroundImage:
            'linear-gradient(to right, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)',
          backgroundSize: '80px 80px',
        }}
      />
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-text-dim/20 text-[120px] font-serif select-none pointer-events-none">
        ✦
      </div>

      <div className="relative max-w-4xl mx-auto px-6">
        <div className="rounded-2xl bg-bg-elevated/80 border border-border-subtle px-10 py-12 shadow-xl shadow-black/30">
          <p className="text-[28px] md:text-[36px] leading-[1.25] font-medium text-text tracking-tight">
            “This is what I imagined AI would do for developers—extensive discovery over existing files and helping developers understand a huge codebase…”
          </p>
          <div className="mt-6 text-text-dim text-[15px]">
            Engineer @ Booking.com
          </div>
        </div>
      </div>
    </section>
  );
}
