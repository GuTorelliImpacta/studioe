/**
 * Itens que o cliente combina. O código do pacote junta os itens escolhidos,
 * nesta ordem, com "_" (ex.: corte_barba_risquinho) — igual à migration 16.
 * Regra: risquinho só existe junto com corte.
 */
export const ITEMS = ["corte", "barba", "sobrancelha", "pezinho", "risquinho"] as const;
export type Item = (typeof ITEMS)[number];

export const ITEM_LABEL: Record<Item, string> = {
  corte: "Corte",
  barba: "Barba",
  sobrancelha: "Sobrancelha",
  pezinho: "Pezinho",
  risquinho: "Risquinho",
};

export type ServiceChoice = Record<Item, boolean>;

export const EMPTY_CHOICE: ServiceChoice = { corte: false, barba: false, sobrancelha: false, pezinho: false, risquinho: false };

/** Liga/desliga um item respeitando a regra do risquinho. */
export function toggleItem(c: ServiceChoice, item: Item, on: boolean): ServiceChoice {
  const next = { ...c, [item]: on };
  if (item === "corte" && !on) next.risquinho = false;
  if (item === "risquinho" && on && !next.corte) return c;
  return next;
}

export function isValidChoice(c: ServiceChoice): boolean {
  return ITEMS.some((i) => c[i]) && (!c.risquinho || c.corte);
}

/** Código do pacote, ou null se a escolha for inválida. */
export function serviceCodeFromChoice(c: ServiceChoice): string | null {
  if (!isValidChoice(c)) return null;
  return ITEMS.filter((i) => c[i]).join("_");
}

export function choiceFromServiceCode(code: string | null | undefined): ServiceChoice | null {
  if (!code) return null;
  const parts = code.split("_");
  if (parts.some((p) => !(ITEMS as readonly string[]).includes(p))) return null;
  const c = { ...EMPTY_CHOICE };
  for (const p of parts) c[p as Item] = true;
  // só aceita o código na forma canônica
  return serviceCodeFromChoice(c) === code ? c : null;
}

export function isServiceCode(v: unknown): v is string {
  return choiceFromServiceCode(typeof v === "string" ? v : null) !== null;
}

/** "1h30" / "1h" */
export function formatDuration(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h}h${String(m).padStart(2, "0")}` : `${h}h`;
}

/** Preço de cada item avulso a partir dos pacotes (risquinho = corte+risquinho − corte). */
export function itemPrices(services: { code: string; price_cents: number }[]): Partial<Record<Item, number>> {
  const by = new Map(services.map((s) => [s.code, s.price_cents]));
  const out: Partial<Record<Item, number>> = {};
  for (const i of ITEMS) {
    if (i === "risquinho") {
      const a = by.get("corte_risquinho");
      const b = by.get("corte");
      if (a !== undefined && b !== undefined) out.risquinho = a - b;
    } else {
      const p = by.get(i);
      if (p !== undefined) out[i] = p;
    }
  }
  return out;
}
