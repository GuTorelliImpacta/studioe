export function EmptyState({ icon, text, action }: { icon?: React.ReactNode; text: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-[var(--radius)] border border-dashed border-border-strong px-6 py-10 text-center">
      {icon && <div className="text-muted">{icon}</div>}
      <p className="text-muted">{text}</p>
      {action}
    </div>
  );
}
