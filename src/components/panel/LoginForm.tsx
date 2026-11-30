"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { pt } from "@/content/pt-BR";
import { getBrowserClient } from "@/lib/supabase/browser";
import { Button } from "@/components/ui/Button";

export function LoginForm({ slug, title, notMember }: { slug: string; title: string; notMember: boolean }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(notMember ? pt.panel.notMember : null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const supabase = getBrowserClient();
    const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (err) {
      setError(pt.panel.loginError);
      setLoading(false);
      return;
    }
    router.replace(`/${slug}/painel`);
    router.refresh();
  }

  const input = "h-14 w-full rounded-[var(--radius)] border border-border-strong bg-surface px-4 text-[18px] outline-none focus:border-text";
  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <h1 className="text-center text-[28px]">{title}</h1>
      <div className="flex flex-col gap-2">
        <label htmlFor="email" className="font-medium">{pt.panel.email}</label>
        <input id="email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} className={input} />
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor="password" className="font-medium">{pt.panel.password}</label>
        <input id="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className={input} />
      </div>
      {error && <p role="alert" className="text-danger">{error}</p>}
      <Button type="submit" full loading={loading}>{pt.panel.login}</Button>
    </form>
  );
}
