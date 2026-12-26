import { pt } from "@/content/pt-BR";

export type DomainErrorCode =
  | "slot_unavailable"
  | "not_identified"
  | "no_session"
  | "max_bookings"
  | "invalid_phone"
  | "phone_exists"
  | "invalid_pin"
  | "trivial_pin"
  | "block_conflict"
  | "rate_limited"
  | "invalid_name"
  | "consent_required"
  | "forbidden"
  | "outside_working_hours"
  | "anonymous_disabled"
  | "offline"
  | "unknown";

const KNOWN: DomainErrorCode[] = [
  "slot_unavailable", "not_identified", "no_session", "max_bookings", "invalid_phone", "phone_exists",
  "invalid_pin", "trivial_pin", "block_conflict", "rate_limited", "invalid_name", "consent_required", "forbidden", "outside_working_hours",
];

export class DomainError extends Error {
  constructor(
    public code: DomainErrorCode,
    public details?: string,
  ) {
    super(code);
    this.name = "DomainError";
  }
}

type RawError = { message?: string; code?: string; details?: string | null } | null | undefined;

/** Converte o erro do PostgREST/Auth em erro de domínio pelo código da mensagem. */
export function toDomainError(err: unknown): DomainError {
  if (err instanceof DomainError) return err;
  const e = err as RawError & { name?: string };
  const message = e?.message ?? "";
  if (KNOWN.includes(message as DomainErrorCode)) {
    return new DomainError(message as DomainErrorCode, e?.details ?? undefined);
  }
  if (/anonymous.*disabled/i.test(message) || (e as { code?: string })?.code === "anonymous_provider_disabled") {
    return new DomainError("anonymous_disabled");
  }
  if (/fetch|network|Failed to fetch|NetworkError/i.test(message) || (typeof navigator !== "undefined" && navigator.onLine === false)) {
    return new DomainError("offline");
  }
  return new DomainError("unknown", message);
}

/** Texto ao usuário (seção 13.4) */
export function errorText(err: unknown): string {
  const { code } = toDomainError(err);
  switch (code) {
    case "slot_unavailable":
      return pt.conflict;
    case "max_bookings":
      return pt.error.maxBookings;
    case "invalid_phone":
      return pt.error.invalidPhone;
    case "invalid_pin":
    case "trivial_pin":
      return pt.error.trivialPin;
    case "block_conflict":
      return pt.error.blockConflict;
    case "rate_limited":
      return pt.error.rateLimited;
    case "invalid_name":
      return pt.error.invalidName;
    case "consent_required":
      return pt.step.consentRequired;
    case "outside_working_hours":
      return "Esse serviço não cabe nesse horário (passa do fim do expediente).";
    case "anonymous_disabled":
      return pt.error.anonymousDisabled;
    case "offline":
      return pt.error.offline;
    default:
      return pt.error.generic;
  }
}
