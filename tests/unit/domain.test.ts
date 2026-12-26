import { describe, expect, it } from "vitest";
import { formatPhone, isValidMobile, maskPhone, normalizePhone } from "@/lib/domain/phone";
import { choiceFromServiceCode, formatDuration, ITEMS, itemPrices, serviceCodeFromChoice, toggleItem, type ServiceChoice } from "@/lib/domain/services";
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
  const c = (items: string[]) => Object.fromEntries(ITEMS.map((i) => [i, items.includes(i)])) as ServiceChoice;
  it("monta o código do pacote na ordem fixa", () => {
    expect(serviceCodeFromChoice(c(["corte"]))).toBe("corte");
    expect(serviceCodeFromChoice(c(["barba", "corte"]))).toBe("corte_barba");
    expect(serviceCodeFromChoice(c(["pezinho"]))).toBe("pezinho");
    expect(serviceCodeFromChoice(c(["sobrancelha"]))).toBe("sobrancelha");
    expect(serviceCodeFromChoice(c(["risquinho", "corte", "pezinho"]))).toBe("corte_pezinho_risquinho");
  });
  it("risquinho só com corte; nada marcado é inválido", () => {
    expect(serviceCodeFromChoice(c(["risquinho"]))).toBeNull();
    expect(serviceCodeFromChoice(c(["barba", "risquinho"]))).toBeNull();
    expect(serviceCodeFromChoice(c([]))).toBeNull();
    expect(toggleItem(c(["barba"]), "risquinho", true).risquinho).toBe(false);
    const off = toggleItem(c(["corte", "risquinho"]), "corte", false);
    expect(off.corte || off.risquinho).toBe(false);
  });
  it("ida e volta e código não canônico", () => {
    for (const code of ["corte", "barba_pezinho", "corte_barba_sobrancelha_pezinho_risquinho"]) {
      expect(serviceCodeFromChoice(choiceFromServiceCode(code)!)).toBe(code);
    }
    expect(choiceFromServiceCode("barba_corte")).toBeNull();
    expect(choiceFromServiceCode("completo")).toBeNull();
  });
  it("preço dos itens e duração", () => {
    const p = itemPrices([
      { code: "corte", price_cents: 5000 },
      { code: "corte_risquinho", price_cents: 6000 },
      { code: "barba", price_cents: 4500 },
    ]);
    expect(p).toEqual({ corte: 5000, risquinho: 1000, barba: 4500 });
    expect(formatDuration(90)).toBe("1h30");
    expect(formatDuration(60)).toBe("1h");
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
      "Fala, João! Passando pra lembrar do seu horário amanhã às 15:00 com o Mauri aqui no Estúdio É 💈 Se precisar desmarcar: https://x/estudio-e",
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
