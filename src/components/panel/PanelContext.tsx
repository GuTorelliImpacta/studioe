"use client";
import { createContext, useContext } from "react";
import type { ShopConfig } from "@/lib/rpc/schemas";

type Ctx = { slug: string; config: ShopConfig; userEmail: string };
const PanelCtx = createContext<Ctx | null>(null);

export function PanelProvider({ children, ...value }: Ctx & { children: React.ReactNode }) {
  return <PanelCtx.Provider value={value}>{children}</PanelCtx.Provider>;
}

export function usePanel(): Ctx {
  const v = useContext(PanelCtx);
  if (!v) throw new Error("usePanel fora do PanelProvider");
  return v;
}
