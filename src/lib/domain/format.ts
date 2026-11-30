export const TZ = "America/Sao_Paulo";

export function formatBRL(cents: number): string {
  const v = cents / 100;
  return Number.isInteger(v) ? `R$ ${v}` : `R$ ${v.toFixed(2).replace(".", ",")}`;
}

export function formatBRLFull(cents: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
}

function parts(d: Date, tz = TZ) {
  const f = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false, weekday: "short",
  });
  const o: Record<string, string> = {};
  for (const p of f.formatToParts(d)) o[p.type] = p.value;
  return o;
}

/** Data local (YYYY-MM-DD) no fuso da barbearia */
export function toLocalDate(d: Date, tz = TZ): string {
  const p = parts(d, tz);
  return `${p.year}-${p.month}-${p.day}`;
}

export function todayLocal(tz = TZ): string {
  return toLocalDate(new Date(), tz);
}

/** HH:MM no fuso da barbearia */
export function formatTime(iso: string | Date, tz = TZ): string {
  const p = parts(new Date(iso), tz);
  return `${p.hour === "24" ? "00" : p.hour}:${p.minute}`;
}

/** Soma dias a uma data YYYY-MM-DD (sem fuso) */
export function addDays(ymd: string, n: number): string {
  const [y, m, d] = ymd.split("-").map(Number) as [number, number, number];
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}

/** Dia da semana (0=dom) de uma data YYYY-MM-DD */
export function weekdayOf(ymd: string): number {
  const [y, m, d] = ymd.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

const WEEKDAYS_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const WEEKDAYS_LONG = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const MONTHS_SHORT = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

export function weekdayShort(ymd: string): string {
  return WEEKDAYS_SHORT[weekdayOf(ymd)]!;
}

export function weekdayLong(ymd: string): string {
  return WEEKDAYS_LONG[weekdayOf(ymd)]!;
}

/** 12/11 */
export function formatDayMonth(ymd: string): string {
  const [, m, d] = ymd.split("-");
  return `${d}/${m}`;
}

/** 12 de nov */
export function formatDayMonthName(ymd: string): string {
  const [, m, d] = ymd.split("-").map(Number) as [number, number, number];
  return `${d} de ${MONTHS_SHORT[m - 1]}`;
}

export function dayNumber(ymd: string): string {
  return String(Number(ymd.slice(8, 10)));
}

/** "Hoje" / "Amanhã" / "Qua" */
export function relativeDayLabel(ymd: string, tz = TZ): string {
  const today = todayLocal(tz);
  if (ymd === today) return "Hoje";
  if (ymd === addDays(today, 1)) return "Amanhã";
  return weekdayShort(ymd);
}

/** "hoje" / "amanhã" / "quarta" (para mensagens) */
export function relativeDayWord(ymd: string, tz = TZ): string {
  const today = todayLocal(tz);
  if (ymd === today) return "hoje";
  if (ymd === addDays(today, 1)) return "amanhã";
  return weekdayLong(ymd);
}

/** "Quarta, 12/11" */
export function longDateLabel(ymd: string): string {
  const w = weekdayLong(ymd);
  return `${w.charAt(0).toUpperCase()}${w.slice(1)}, ${formatDayMonth(ymd)}`;
}

/** Converte data local + HH:MM no fuso SP (UTC−3, sem horário de verão desde 2019) para ISO UTC */
export function localToIso(ymd: string, hhmm: string): string {
  return new Date(`${ymd}T${hhmm}:00-03:00`).toISOString();
}

export function initials(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}
