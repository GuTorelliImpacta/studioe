import Image from "next/image";
import { initials } from "@/lib/domain/format";

export function Avatar({ name, photo, color, size = 72 }: { name: string; photo?: string | null; color?: string | null; size?: number }) {
  if (photo) {
    return <Image src={photo} alt="" width={size} height={size} className="rounded-full object-cover" style={{ width: size, height: size }} />;
  }
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 items-center justify-center rounded-full border-2 bg-surface-2 font-display font-bold text-text"
      style={{ width: size, height: size, borderColor: color ?? "var(--border-strong)", fontSize: size * 0.36 }}
    >
      {initials(name)}
    </span>
  );
}
