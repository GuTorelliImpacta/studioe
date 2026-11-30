import Link from "next/link";
import { env } from "@/lib/env";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
      <h1 className="text-[28px]">Página não encontrada</h1>
      <p className="text-muted">Esse endereço não existe por aqui.</p>
      <Link href={`/${env.NEXT_PUBLIC_DEFAULT_SLUG}`} className="underline underline-offset-4">Ir para o início</Link>
    </main>
  );
}
