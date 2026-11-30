# Agendamento Estudio É

Link de agendamento para clientes + painel da barbearia. Next.js 15 (Vercel, `gru1`) com backend 100% Supabase (Postgres, RLS, RPCs, Auth anônimo, Realtime, pg_cron, Storage).

- **Site:** https://estudio-e-agenda.vercel.app/estudio-e
- **Painel:** https://estudio-e-agenda.vercel.app/estudio-e/painel
- **Guia de configuração:** [`docs/SETUP.md`](docs/SETUP.md) · **Decisões:** [`docs/DECISIONS.md`](docs/DECISIONS.md)

## Rodar localmente

```bash
cp .env.example .env.local   # preencha URL e chave PUBLICÁVEL do Supabase
npm install
npm run dev                  # http://localhost:3000/estudio-e
```

## Scripts

| Comando | O que faz |
|---|---|
| `npm run lint` / `npm run typecheck` | ESLint e `tsc --noEmit` |
| `npm test` | Testes unitários (domínio, mensagens, erros, `.ics`) |
| `npm run test:integration` | RLS, concorrência (20 sessões), "tanto faz", limite de 2, Realtime — contra o Supabase |
| `supabase/tests/001_dominio.sql` | Testes SQL (rodar no SQL Editor; termina com `ALL_TESTS_PASSED`) |

## Estrutura

```
supabase/migrations   SQL versionado (aplicado via MCP apply_migration)
supabase/seed.sql     dados da Estudio É (idempotente)
src/app/[slug]        início, agendar, meus-horarios, privacidade, painel/*
src/components        ui · booking · panel
src/lib/rpc           wrappers tipados das RPCs + Zod + mapa de erros
src/content           textos (pt-BR.ts) e mensagens de WhatsApp
```

Regra central: o navegador só lê o que a RLS permite e só escreve chamando RPCs. Nenhuma `service_role` no projeto.
