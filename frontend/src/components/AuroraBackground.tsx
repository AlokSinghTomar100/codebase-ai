export default function AuroraBackground() {
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      {/* Aurora blobs */}
      <div
        className="aurora-a absolute top-[-20%] left-[-10%] w-[60vw] h-[60vw] rounded-full opacity-60"
        style={{
          background:
            'radial-gradient(circle at 30% 30%, rgba(255,85,67,0.22), rgba(255,85,67,0) 60%)',
          filter: 'blur(80px)',
        }}
      />
      <div
        className="aurora-b absolute top-[10%] right-[-15%] w-[55vw] h-[55vw] rounded-full opacity-60"
        style={{
          background:
            'radial-gradient(circle at 70% 40%, rgba(120,120,255,0.14), rgba(120,120,255,0) 60%)',
          filter: 'blur(90px)',
        }}
      />
      <div
        className="aurora-a absolute bottom-[-20%] left-[20%] w-[50vw] h-[50vw] rounded-full opacity-50"
        style={{
          background:
            'radial-gradient(circle at 50% 50%, rgba(255,85,67,0.12), rgba(255,85,67,0) 65%)',
          filter: 'blur(100px)',
          animationDelay: '-6s',
        }}
      />

      {/* Fine dot grid, masked */}
      <div
        className="absolute inset-0 opacity-[0.05]"
        style={{
          backgroundImage:
            'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.9) 1px, transparent 0)',
          backgroundSize: '28px 28px',
          maskImage:
            'radial-gradient(ellipse at 50% 30%, black 40%, transparent 80%)',
          WebkitMaskImage:
            'radial-gradient(ellipse at 50% 30%, black 40%, transparent 80%)',
        }}
      />

      {/* Grain */}
      <div className="absolute inset-0 grain-overlay" />
    </div>
  );
}
