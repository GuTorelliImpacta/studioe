import Image from "next/image";

export function Logo({ size = 96, priority = false }: { size?: number; priority?: boolean }) {
  return <Image src="/brand/logo-estudio-e.png" alt="Estúdio É" width={size} height={size} priority={priority} />;
}
