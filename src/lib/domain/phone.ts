/** Só dígitos; com 10–11 dígitos prefixa 55. Mesma regra de private.normalize_phone. */
export function normalizePhone(input: string): string | null {
  let v = input.replace(/\D/g, "");
  if (v.length === 10 || v.length === 11) v = "55" + v;
  return /^55[1-9][0-9]9[0-9]{8}$/.test(v) ? v : null;
}

export function isValidMobile(input: string): boolean {
  return normalizePhone(input) !== null;
}

/** Máscara progressiva: (11) 9 9999-9999 */
export function maskPhone(input: string): string {
  let d = input.replace(/\D/g, "");
  if (d.startsWith("55") && d.length > 11) d = d.slice(2);
  d = d.slice(0, 11);
  if (d.length === 0) return "";
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 3) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 7) return `(${d.slice(0, 2)}) ${d.slice(2, 3)} ${d.slice(3)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 3)} ${d.slice(3, 7)}-${d.slice(7)}`;
}

/** 5511988462655 → (11) 98846-2655 */
export function formatPhone(e164: string): string {
  const d = e164.replace(/\D/g, "");
  const local = d.startsWith("55") ? d.slice(2) : d;
  if (local.length !== 11) return e164;
  return `(${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}`;
}
