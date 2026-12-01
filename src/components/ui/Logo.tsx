import Image from "next/image";

/** "full": arte completa com o nome. "emblem": só o rosto, para tamanhos pequenos (o nome fica ilegível). */
export function Logo({ size = 96, priority = false, variant = "full" }: { size?: number; priority?: boolean; variant?: "full" | "emblem" }) {
  const src = variant === "emblem" ? "/brand/logo-emblema.png" : "/brand/logo-estudio-e.png";
  return <Image src={src} alt="Estúdio É" width={size} height={size} priority={priority} />;
}
