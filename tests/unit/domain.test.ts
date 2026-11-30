import { describe, expect, it } from "vitest";
import { formatPhone, isValidMobile, maskPhone, normalizePhone } from "@/lib/domain/phone";
import { choiceFromServiceCode, serviceCodeFromChoice } from "@/lib/domain/services";
import { addDays, formatBRL, formatBRLFull, formatTime, localToIso, toLocalDate, weekdayOf } from "@/lib/domain/format";
import { msg, waLink } from "@/content/whatsapp";
import { errorText, toDomainError } from "@/lib/rpc/errors";
import { buildIcs } from "@/lib/ics";
import { pt, t } from "@/content/pt-BR";

describe("telefone", () => {
  it("normaliza para E.164 só dígitos", () => {
    expect(normalizePhone("(11) 98846-2655")).toBe("5511988462655");
    expect(normalizePhone("5511988462655")).toBe("5511988462655");
    expect(normalizePhone("+55 11 9 8846 2655")).toBe("5511988462655");
  });
  it("rejeita fixo e número curto", () => {
    expect(normalizePhone("(11) 3846-2655")).toBeNull();
    expect(normalizePhone("1198846")).toBeNull();
    expect(isValidMobile("(01) 98846-2655")).toBe(false);
  });
  it("aplica máscara progressiva e formata", () => {
    expect(maskPhone("11")).toBe("(11");
    expect(maskPhone("119884")).toBe("(11) 9 884");
    expect(maskPhone("11988462655")).toBe("(11) 9 8846-2655");
    expect(formatPhone("5511988462655")).toBe("(11) 98846-2655");
  });
});

describe("serviços", () => {
  it("monta o pacote a partir das escolhas", () => {
    expect(serviceCodeFromChoice({ base: "corte", beard: false, brow: false })).toBe("corte");
    expect(serviceCodeFromChoice({ base: "corte", beard: true, brow: false })).toBe("corte_barba");
    expect(serviceCodeFromChoice({ base: "corte", beard: false, brow: true })).toBe("corte_sobrancelha");
    expect(serviceCodeFromChoice({ base: "corte", beard: true, brow: true })).toBe("completo");
  });
  it("barba sozinha ignora sobrancelha (não existe barba + sobrancelha sem corte)", () => {
    expect(serviceCodeFromChoice({ base: "barba", beard: true, brow: true })).toBe("barba");
  });
  it("ida e volta", () => {
    for (const c of ["corte", "corte_barba", "corte_sobrancelha", "completo", "barba"]) {
      expect(serviceCodeFromChoice(choiceFromServiceCode(c)!)).toBe(c);
    }
    expect(choiceFromServiceCode("x")).toBeNull();
  });
});

describe("formatação", () => {
  it("R$", () => {
    expect(formatBRL(5000)).toBe("R$ 50");
    expect(formatBRL(1050)).toBe("R$ 10,50");
    expect(formatBRLFull(8000)).toMatch(/R\$\s?80,00/);
  });
  it("datas no fuso de São Paulo", () => {
    const iso = localToIso("2026-12-07", "15:00");
    expect(iso).toBe("2026-12-07T18:00:00.000Z");
    expect(formatTime(iso)).toBe("15:00");
    expect(toLocalDate(new Date("2026-12-08T02:30:00Z"))).toBe("2026-12-07");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(weekdayOf("2026-12-06")).toBe(0);
  });
  it("t() troca variáveis", () => {
    expect(t(pt.error.pinWrong, { n: 3 })).toBe("Senha incorreta. Você tem mais 3 tentativas.");
  });
});

describe("mensagens de WhatsApp", () => {
  it("monta link wa.me com texto codificado", () => {
    expect(waLink("5511988462655", "Oi! Tudo bem?")).toBe("https://wa.me/5511988462655?text=Oi!%20Tudo%20bem%3F");
  });
  it("lembrete", () => {
    expect(msg.reminder({ nome: "João", dia: "amanhã", hora: "15:00", barbeiro: "Mauri", link: "https://x/estudio-e" })).toBe(
      "Fala, João! Passando pra lembrar do seu horário amanhã às 15:00 com o Mauri aqui no Estudio É 💈 Se precisar desmarcar: https://x/estudio-e",
    );
  });
  it("desmarcar em cima da hora", () => {
    expect(msg.lateCancel({ nome: "Jota", dia: "hoje", hora: "11:00", barbeiro: "Álvaro" })).toContain("Tenho horário hoje às 11:00 com o Álvaro");
  });
  it("código de ativação não vaza nada além do necessário", () => {
    const m = msg.activationCode({ nome: "Zé", codigo: "123456", link: "https://x/estudio-e/meus-horarios", dias: 7 });
    expect(m).toContain("123456");
    expect(m).toContain("vale 7 dias");
    expect(m).toContain("Não passe esse código pra ninguém");
  });
  it("cliente sumido e esqueci a senha", () => {
    expect(msg.lapsed({ nome: "Zé", link: "L" })).toContain("Agenda aqui rapidinho: L");
    expect(msg.forgotPin({ nome: "Zé", telefone: "(11) 9 1234-5678" })).toContain("Aqui é o Zé ((11) 9 1234-5678)");
  });
});

describe("mapa de erros das RPCs", () => {
  it("mapeia pelo código da mensagem", () => {
    expect(toDomainError({ message: "slot_unavailable", code: "PT409" }).code).toBe("slot_unavailable");
    expect(errorText({ message: "slot_unavailable" })).toBe(pt.conflict);
    expect(errorText({ message: "max_bookings" })).toBe(pt.error.maxBookings);
    expect(errorText({ message: "trivial_pin" })).toBe(pt.error.trivialPin);
    expect(errorText({ message: "block_conflict", details: "Mauri 15:00" })).toBe(pt.error.blockConflict);
    expect(errorText({ message: "rate_limited" })).toBe(pt.error.rateLimited);
    expect(errorText({ message: "qualquer coisa" })).toBe(pt.error.generic);
  });
});

describe(".ics", () => {
  it("gera VEVENT válido", () => {
    const ics = buildIcs(
      { uid: "abc", start: "2026-12-07T18:00:00.000Z", end: "2026-12-07T19:00:00.000Z", title: "Corte, com o Mauri", location: "Av. X; 1" },
      new Date("2026-12-01T00:00:00Z"),
    );
    expect(ics).toContain("BEGIN:VEVENT");
    expect(ics).toContain("DTSTART:20261207T180000Z");
    expect(ics).toContain("DTEND:20261207T190000Z");
    expect(ics).toContain("SUMMARY:Corte\\, com o Mauri");
    expect(ics).toContain("LOCATION:Av. X\\; 1");
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });
});
