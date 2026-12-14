export type StatusTone = "plum" | "amber" | "blue" | "green" | "red" | "neutral";

interface StatusDotProps {
  tone: StatusTone;
  label: string;
  muted?: boolean;
}

const TONE_COLOR: Record<StatusTone, string> = {
  plum: "bg-[var(--plum-9)]",
  amber: "bg-[var(--amber-9)]",
  blue: "bg-[var(--blue-9)]",
  green: "bg-[var(--green-9)]",
  red: "bg-[var(--red-9)]",
  neutral: "bg-ink-8",
};

export function StatusDot({ tone, label, muted = false }: StatusDotProps) {
  return (
    <span
      className={`inline-flex items-center gap-2 text-[length:var(--text-body)] leading-[var(--leading-body)] ${
        muted ? "text-ink-11" : "text-ink-12"
      }`}
    >
      <span className="relative inline-flex size-2 shrink-0 items-center justify-center">
        <span
          aria-hidden="true"
          className={`relative inline-flex size-2 rounded-full ${TONE_COLOR[tone]}`}
        />
      </span>
      <span>{label}</span>
    </span>
  );
}
