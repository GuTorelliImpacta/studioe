export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`skeleton rounded-[var(--radius)] ${className}`} aria-hidden="true" />;
}
