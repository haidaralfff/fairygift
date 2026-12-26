/* Ornamen kado untuk beranda. Semuanya dekoratif, jadi disembunyikan dari pembaca layar. */

export function ScallopEdge({ className }: { className: string }) {
  return <div aria-hidden="true" className={`fg-scallop ${className}`} />;
}

export function RibbonBow({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 92" aria-hidden="true" className={className}>
      <path d="M56 38 34 88l10-5 7 8 15-51Z" fill="var(--fg-ribbon-deep)" />
      <path d="M64 38 86 88l-10-5-7 8-15-51Z" fill="var(--fg-ribbon-deep)" />
      <path
        d="M60 34C46 12 20 0 9 8c-10 8-8 42 3 50 12 7 36-6 48-24Z"
        fill="var(--fg-ribbon)"
      />
      <path
        d="M60 34c14-22 40-34 51-26 10 8 8 42-3 50-12 7-36-6-48-24Z"
        fill="var(--fg-ribbon)"
      />
      <path d="M60 34C46 24 28 19 20 25c-5 5-3 16 3 18 9 3 26-2 37-9Z" fill="var(--fg-ribbon-deep)" />
      <path d="M60 34c14-10 32-15 40-9 5 5 3 16-3 18-9 3-26-2-37-9Z" fill="var(--fg-ribbon-deep)" />
      <rect x="50" y="23" width="20" height="23" rx="7" fill="var(--fg-ribbon)" />
    </svg>
  );
}

/* Untaian pita selebar layar tempat stempel kategori menggantung. */
export function RibbonGarland({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 1200 100"
      preserveAspectRatio="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M0 20C150 90 250 90 400 50S650 10 800 50s250 40 400-30"
        fill="none"
        stroke="var(--fg-ribbon)"
        strokeWidth="7"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

/* Batas bergelombang: warna seksi berikutnya naik, pita mengikuti lengkungnya. */
export function RibbonWave({ className = "" }: { className?: string }) {
  return (
    <div aria-hidden="true" className={`relative ${className}`}>
      <svg viewBox="0 0 1200 100" preserveAspectRatio="none" className="block h-16 w-full md:h-24">
        <path d="M0 30C200 100 400 100 600 50S1000 0 1200 60V101H0Z" fill="var(--fg-rose-soft)" />
        <path
          d="M0 30C200 100 400 100 600 50S1000 0 1200 60"
          fill="none"
          stroke="var(--fg-ribbon)"
          strokeWidth="7"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <RibbonBow className="absolute left-1/2 top-1/2 w-20 -translate-x-1/2 -translate-y-[37%] md:w-28" />
    </div>
  );
}
