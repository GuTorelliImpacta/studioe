export function StickyFooter({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div className="h-28" aria-hidden="true" />
      <div className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-border bg-bg/95 px-4 pt-3 backdrop-blur">
        <div className="mx-auto w-full max-w-md">{children}</div>
      </div>
    </>
  );
}
