# Segurança — Agendamento Estúdio É

Auditoria feita em 30/11/2026. Este documento lista **o que protegemos, contra quê e como**, e o que ainda depende de ação manual.

## Dados que guardamos

| Dado | Onde | Quem lê |
|---|---|---|
| Telefone e nome/apelido do cliente | `public.clients` | O próprio cliente (pelo celular vinculado) e a equipe da barbearia |
| Senha de 4 números (PIN) | `private.client_secrets`, **só o hash bcrypt** | Ninguém (nem a barbearia) |
| Código de ativação (6 números) | `private.client_secrets`, **só o hash bcrypt**, validade 7–30 dias | Ninguém; aparece uma única vez no painel |
| Horários | `public.appointments` | O próprio cliente e a equipe |
| Consentimento de WhatsApp | `clients.whatsapp_consent_at` | A equipe |
| Trilha de auditoria | `private.audit_log` (só ids e **nomes** das colunas alteradas, nunca valores) | Só pelo dashboard do Supabase |

Banco em São Paulo (`sa-east-1`), site em `gru1`. HTTPS em tudo (HSTS com preload).

## Ameaças e controles

| Ameaça | Controle | Onde |
|---|---|---|
| Visitante lê dados de clientes pela API | RLS em todas as tabelas + `anon` **sem SELECT** nas tabelas pessoais. Disponibilidade só pela RPC, sem dado pessoal. | migrations 3, 12 e 15; teste de integração "RLS de fora" |
| Escrita direta nas tabelas | `insert/update/delete` revogados de `anon` e `authenticated`; tudo passa por RPC que valida regra de negócio | migrations 3, 12 |
| Funções do banco chamadas indevidamente | Implementações `security definer` no schema `private` (fora da API), com `search_path = ''`; `public` só tem invólucros `security invoker`; `EXECUTE` mínimo por papel; checagem de membro/cliente **dentro** de cada função | migrations 7, 11, 12 |
| Cliente vendo dado de outro cliente | Toda RPC de cliente usa `current_client_id()` (vínculo do aparelho); RLS explícita "sessão anônima só vê o que é dela" | migrations 6, 15; SQL T12 |
| Sessão de cliente acessando o painel | `is_shop_member` exige sessão **não anônima**, vínculo em `shop_members` e 2º fator quando ativado | migrations 3, 14; SQL T11; integração 403 |
| Alguém cria conta de e-mail e tenta o painel | Gatilho em `auth.users` só aceita e-mails da `private.staff_allowlist`; mesmo cadastrado, sem `shop_members` não vê nada | migration 12; SQL S1 |
| Senha do painel vazada | **Verificação em duas etapas (TOTP)** em Painel → Segurança; o banco recusa sessão sem AAL2 quando o fator está ativo | migration 14; teste e2e de MFA |
| Força bruta no PIN | 5 erros → 15 min; 3º bloqueio em 7 dias → 24h; contador gravado sem `raise` (não volta atrás) | migration 12; SQL T14 |
| Força bruta / enumeração por robô | Limites por sessão, por telefone **e por IP**: consulta 10/min · 20/h por telefone · 120/h por IP; cadastro 5/min · 5/h por telefone · 60/h por IP; login 5/min · 60/h por IP; agendar 10/min | migration 12 |
| Descobrir nomes pelo telefone | `client_check_phone`/`client_login` não devolvem mais o nome | migration 12; SQL S4 |
| "Sequestro" de conta criada por encaixe ou com senha liberada | Criar a senha exige **código de 6 dígitos** que a barbearia manda ao WhatsApp do cliente; 5 tentativas; expira; uso único | migration 13; SQL S5/S6 |
| Agendamento duplo | Exclusion constraint no banco; testado com 20 sessões simultâneas → 1 sucesso | migration 2; integração |
| Mensagens falsas no tempo real | Canais privados: horários livres (qualquer um ouve, **ninguém envia**) e agenda do painel (só membros ouvem). Payload sem dado pessoal | migrations 8, 12; integração |
| Upload malicioso no Storage | Bucket `brand` aceita só imagem até 2 MB; cada barbearia só escreve na pasta `<barbershop_id>/` | migrations 10, 12 |
| XSS no site | CSP com **nonce por requisição** + `strict-dynamic` (sem `unsafe-inline` em scripts); React escapa conteúdo; JSON-LD escapado | `src/middleware.ts`, `src/lib/csp.ts` |
| Clickjacking / vazamento | `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `COOP same-origin`, `Referrer-Policy`, `Permissions-Policy` | `next.config.ts` |
| Texto gigante / abuso de campo | Nome ≤ 40, motivo e observação ≤ 200 caracteres (no banco) | migrations 2, 12 |
| Chave secreta vazada | Projeto **não usa `service_role`**; só a chave publicável vai ao navegador. Repositório varrido: nenhuma credencial | — |
| Dependência vulnerável | `npm audit`: **0 vulnerabilidades**; Dependabot semanal | `package.json`, `.github/dependabot.yml` |
| Código não revisado mexendo em produção | Deploys de **preview** da Vercel protegidos por login da Vercel; produção continua pública | Vercel → Deployment Protection |
| Perda de dados | Backup diário via GitHub Actions (precisa do secret `SUPABASE_DB_URL`) ou plano Pro | `.github/workflows/backup.yml` |

## LGPD

- Mínimo de dados: telefone + nome/apelido; consentimento registrado com data.
- Página de privacidade explica o que, para quê, por quanto tempo, como protegemos e como pedir exclusão.
- Exclusão a pedido: Painel → Clientes → "Apagar dados pessoais".
- **Retenção automática**: cliente sem horário há 24 meses é anonimizado (cron semanal). Auditoria guardada por 12 meses. Usuários anônimos abandonados apagados em 30 dias; aparelhos parados há 180 dias, desligados.

## Testes de segurança

- `supabase/tests/001_dominio.sql` — 19 testes (regras, RLS, PIN).
- `supabase/tests/002_seguranca.sql` — 10 testes (allowlist, permissões, código de ativação, MFA, auditoria, limites).
- `tests/integration` — 11 testes contra o Supabase real (RLS de fora, 403, canal privado, concorrência, mensagem falsa no tempo real, painel).
- e2e no navegador: agendamento completo com CSP ativa e fluxo completo de MFA.

## Pendências (ação manual)

1. **Ativar a verificação em duas etapas** na sua conta: Painel → Segurança. ⚠️ O mais importante.
2. **Trocar a senha provisória** (Painel → Segurança → Trocar senha).
3. **Backup**: cadastrar o secret `SUPABASE_DB_URL` no GitHub (SETUP, parte J) — hoje não há backup.
4. **Rate limit de usuários anônimos** no Supabase: subir para 100/h (SETUP, E2).
5. **Plano Pro do Supabase** liga a proteção contra senhas vazadas (HaveIBeenPwned) e o backup automático.
6. (Opcional) CAPTCHA Cloudflare Turnstile no login anônimo antes de divulgar o link em massa.

## Riscos aceitos

- **Sem verificação do telefone por SMS/WhatsApp** no cadastro: alguém pode se cadastrar com o número de outra pessoa (antes dela). Efeito: o dono real precisa pedir à barbearia um código de ativação. Mitigado por limites por IP/telefone e pelo teto de 2 horários por cliente. Resolver de vez exige API paga de WhatsApp/SMS (backlog).
- **Bloqueio do PIN pode ser provocado por terceiros** (errar de propósito 5 vezes). Efeito: o cliente espera 15 min ou pede à barbearia.
- Advisor `auth_allow_anonymous_sign_ins` nas tabelas internas do `pg_cron` (gerenciadas pelo Supabase, fora da API).
