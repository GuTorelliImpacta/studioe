export type ServiceCode = "corte" | "corte_barba" | "corte_sobrancelha" | "completo" | "barba";

export type ServiceChoice = { base: "corte" | "barba"; beard: boolean; brow: boolean };

/** Monta o pacote a partir das escolhas. Sobrancelha só existe com corte. */
export function serviceCodeFromChoice(c: ServiceChoice): ServiceCode {
  if (c.base === "barba") return "barba";
  if (c.beard && c.brow) return "completo";
  if (c.beard) return "corte_barba";
  if (c.brow) return "corte_sobrancelha";
  return "corte";
}

export function choiceFromServiceCode(code: string | null | undefined): ServiceChoice | null {
  switch (code) {
    case "corte":
      return { base: "corte", beard: false, brow: false };
    case "corte_barba":
      return { base: "corte", beard: true, brow: false };
    case "corte_sobrancelha":
      return { base: "corte", beard: false, brow: true };
    case "completo":
      return { base: "corte", beard: true, brow: true };
    case "barba":
      return { base: "barba", beard: false, brow: false };
    default:
      return null;
  }
}

export function isServiceCode(v: unknown): v is ServiceCode {
  return choiceFromServiceCode(typeof v === "string" ? v : null) !== null;
}
