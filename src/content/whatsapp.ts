/** Mensagens prontas de WhatsApp (seção 7.2). Funções puras, testadas em tests/unit. */

export function waLink(phoneE164: string, text?: string): string {
  const n = phoneE164.replace(/\D/g, "");
  return text ? `https://wa.me/${n}?text=${encodeURIComponent(text)}` : `https://wa.me/${n}`;
}

export function telLink(phoneE164: string): string {
  return `tel:+${phoneE164.replace(/\D/g, "")}`;
}

export const msg = {
  contact: (nome?: string | null) =>
    nome
      ? `Oi! Aqui é o ${nome}, vim pelo site de agendamento do Estudio É.`
      : "Oi! Vim pelo site de agendamento do Estudio É.",
  lateCancel: (p: { nome: string; dia: string; hora: string; barbeiro: string }) =>
    `Oi! Aqui é o ${p.nome}. Tenho horário ${p.dia} às ${p.hora} com o ${p.barbeiro} e não vou conseguir ir. Foi mal pelo aviso em cima da hora!`,
  forgotPin: (p: { nome?: string | null; telefone: string }) =>
    `Oi! Aqui é o ${p.nome || "cliente"} (${p.telefone}). Esqueci minha senha do agendamento, consegue liberar uma nova?`,
  reminder: (p: { nome: string; dia: string; hora: string; barbeiro: string; link: string }) =>
    `Fala, ${p.nome}! Passando pra lembrar do seu horário ${p.dia} às ${p.hora} com o ${p.barbeiro} aqui no Estudio É 💈 Se precisar desmarcar: ${p.link}`,
  shopCancelled: (p: { nome: string; diaSemana: string; hora: string; link: string }) =>
    `Fala, ${p.nome}! Precisamos desmarcar seu horário de ${p.diaSemana} às ${p.hora}, foi mal pelo imprevisto. Escolhe outro horário aqui: ${p.link}`,
  /** Barbearia → cliente: código para criar a senha (encaixe ou senha liberada) */
  activationCode: (p: { nome: string; codigo: string; link: string; dias: number }) =>
    `Fala, ${p.nome}! Seu código pra criar a senha do agendamento do Estudio É é ${p.codigo} (vale ${p.dias} dias). É só entrar em ${p.link}, digitar seu WhatsApp e esse código. Não passe esse código pra ninguém.`,
  /** Cliente → barbearia: pedir o código */
  needCode: (p: { telefone: string }) =>
    `Oi! Meu WhatsApp é ${p.telefone}. Preciso do código pra criar minha senha do agendamento do Estudio É.`,
  lapsed: (p: { nome: string; link: string }) =>
    `Fala, ${p.nome}! Faz um tempinho que você não aparece aqui no Estudio É. Bora dar aquele trato no visual? Agenda aqui rapidinho: ${p.link}`,
};
