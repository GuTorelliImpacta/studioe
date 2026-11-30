# Guia de configuração — Agendamento Estudio É

Este guia é para quem **nunca configurou** Supabase ou Vercel. Cada passo diz **o que é**, **onde clicar**, **como saber que deu certo** e **o que fazer se der errado**.

- 🧑 **Gustavo faz** = você faz no painel (dashboard) do Supabase ou da Vercel.
- 🤖 **Claude Code faz** = o Claude faz pelo conector (MCP) do Supabase ou da Vercel. É só pedir.

**Como está hoje (30/11/2026):**

| Item | Valor |
|---|---|
| Site no ar | https://estudio-e-agenda.vercel.app/estudio-e |
| Painel | https://estudio-e-agenda.vercel.app/estudio-e/painel |
| Projeto Supabase | `estudio-e-prod` (ref `zotpiebxtrodbobefzbt`), região São Paulo |
| Projeto Vercel | `estudio-e-agenda` (time "Torelli's team"), região `gru1` |
| Repositório | `GuTorelliImpacta/studioe` |

---

## A — Conceitos em 5 minutos

**Projeto Supabase.** É um "pacote" com um banco de dados Postgres e serviços em volta (login, tempo real, arquivos). Cada projeto tem um endereço (`https://<ref>.supabase.co`).

**Postgres.** O banco de dados. Guarda barbearia, barbeiros, serviços, clientes e agendamentos em tabelas.

**API automática.** O Supabase cria sozinho uma API em cima do banco. O site conversa com ela usando a biblioteca `supabase-js`.

**Chave publicável × `service_role`.**
- A **publicável** (`sb_publishable_…`) pode ficar no navegador: ela sozinha não dá acesso a nada além do que as regras permitem.
- A **`service_role`** passa por cima de todas as regras. **Este projeto não usa e ela nunca deve ir para o site, a Vercel ou o GitHub.**

**RLS (Row Level Security) — o "porteiro por linha".** Toda tabela tem um porteiro que olha cada linha e pergunta "quem está pedindo pode ver esta linha?". Exemplo: um cliente só vê os próprios agendamentos; um visitante sem login não vê nenhum cliente. Escrever direto nas tabelas é proibido para todo mundo.

**RPC — "função do banco que o site chama".** Em vez de o site gravar nas tabelas, ele chama funções prontas no banco (ex.: `book_appointment`). A função confere todas as regras (horário livre, 30 min de antecedência, máximo de 2 horários…) e só então grava.

**Login anônimo.** O cliente não cria conta com e-mail. Quando ele chega no passo da identificação, o site cria um "usuário anônimo" para aquele celular e liga esse celular ao cliente (WhatsApp + PIN). Assim o celular fica lembrado por 180 dias.

**Realtime.** Quando um horário é marcado ou desmarcado, o banco avisa na hora: a página pública atualiza os horários livres e o painel atualiza a agenda, sem recarregar.

**pg_cron.** Um "despertador" dentro do banco que roda limpezas todo dia (usuários anônimos abandonados, limites de tentativas antigos).

**Desenho da arquitetura**

```
Celular (cliente/barbeiro)
   │  HTTPS
   ▼
Vercel ── Next.js (páginas, Server Components, imagem de compartilhamento)
   │  supabase-js (chave publicável + sessão do usuário)
   ▼
Supabase
   ├── Auth ........ login anônimo (clientes) · e-mail+senha (barbearia)
   ├── Postgres .... tabelas + RLS + funções RPC + triggers + pg_cron
   ├── Realtime .... broadcast "agenda_changed" (privado) e "slots_changed" (público)
   └── Storage ..... bucket público "brand" (fotos dos barbeiros)
```

---

## B — Criar os projetos 🧑 (já feito para o prod)

1. Entre em https://supabase.com/dashboard → **New project**.
2. Nome: `estudio-e-prod` (e, quando quiser um ambiente de testes, `estudio-e-dev`). Região: **South America (São Paulo)**.
3. Crie uma senha forte para o banco e **guarde num gerenciador de senhas** (Bitwarden, 1Password…). Ela é usada no backup.
4. **Deu certo se** o projeto aparece como "Healthy" na lista.
5. **Se der errado** ("limite de projetos"): pause um projeto antigo que não usa (Project Settings → General → Pause) ou crie o dev em outra organização Free.

**Plano Free × Pro**

| | Free | Pro (US$ 25/mês) |
|---|---|---|
| Pausa por inatividade | **Sim**, depois de ~1 semana sem uso | Não |
| Backup automático | **Não** (usamos o GitHub Actions, parte J) | Diário, 7 dias |

Recomendação: quando a barbearia começar a usar de verdade, **passe o prod para o Pro**. A Vercel Hobby (grátis) é só para uso pessoal/não comercial; para um cliente real, o certo é a Vercel Pro (US$ 20/mês).

---

## C — Conectar o MCP do Supabase ao Claude Code 🧑

1. Em claude.ai → Settings → **Connectors**, conecte "Supabase" com a sua conta.
2. Peça ao Claude: *"liste meus projetos do Supabase"*.
3. **Deu certo se** aparece `estudio-e-prod`.
4. **Se der errado**: reconecte o conector; confira se está logado na conta certa do Supabase.

---

## D — Banco 🤖 (já feito)

O Claude aplicou, nesta ordem, os arquivos de `supabase/migrations/` (1 a 11), rodou o `supabase/seed.sql`, os testes de `supabase/tests/001_dominio.sql` e os advisors.

**Como você confere:**
- **Table Editor** (menu lateral): devem existir `barbershops` (1 linha), `barbers` (Mauri, Álvaro), `services` (5), `working_hours` (12), `clients`, `appointments`, `client_devices`, `shop_members`.
- **SQL Editor** → New query → cole e rode:
  ```sql
  select name, price_cents/100 as reais from public.services order by display_order;
  ```
  Deve listar os 5 serviços com R$ 50, 70, 60, 80 e 20.
- **Advisors** (menu lateral → Advisors → Security): o único aviso esperado é "Leaked password protection" (recurso do plano Pro).

---

## E — Auth 🧑 (IMPORTANTE: faltam 2 itens)

### E1. Ligar o login anônimo ✅ feito (30/11)
Sem isso o cliente **não consegue agendar** (aparece "O agendamento está temporariamente indisponível").
1. Supabase → projeto `estudio-e-prod` → **Authentication → Sign In / Providers**.
2. Ative **"Allow anonymous sign-ins"** → Save.
3. **Deu certo se** um agendamento de teste pelo celular chega até a tela "Confere aí".

### E2. Subir o limite de usuários anônimos
No dia do lançamento muitos clientes podem estar no mesmo IP da operadora.
1. **Authentication → Rate Limits** → "Rate limit for anonymous users" → **100** por hora → Save.

### E3. Site URL e Redirect URLs
1. **Authentication → URL Configuration**.
2. Site URL: `https://estudio-e-agenda.vercel.app` (troque pelo domínio próprio quando tiver).
3. Redirect URLs: o mesmo domínio e `http://localhost:3000`.

### E4. Usuário do painel ✅ já criado — troque a senha e ative as duas etapas
O usuário `gutorelliviscondi@gmail.com` foi criado já confirmado e vinculado em `shop_members`, com uma **senha provisória** que o Claude te passou no chat.
1. Entre no painel → **Segurança** (ícone de escudo) → **Trocar senha** (12+ caracteres).
2. Na mesma tela → **Ativar com app autenticador** → leia o QR code no Google Authenticator (ou Authy, 1Password…) → digite o código. A partir daí, entrar no painel pede senha **e** o código do celular. ⚠️ Guarde a chave mostrada abaixo do QR num lugar seguro: se perder o celular, é com ela que você recupera.
3. **Novo membro da equipe:** só e-mails autorizados conseguem ter conta (proteção contra cadastro de estranhos). Peça ao Claude: *"autorize o e-mail X na equipe da estudio-e"* — ele adiciona em `private.staff_allowlist`, cria o usuário e o vínculo em `shop_members`.
4. Perdeu o celular do 2º fator: Supabase → **Authentication → Users** → usuário → remover o fator MFA; entre de novo e reative.

### E5. Cadastro aberto por e-mail ✅ já bloqueado pelo banco
Um gatilho no banco recusa qualquer conta de e-mail fora da lista da equipe. Não precisa mexer no dashboard (desligar o signup lá pode afetar o login anônimo).

---

## F — Storage: fotos dos barbeiros 🧑

1. Supabase → **Storage** → bucket **`brand`** (já existe, é público).
2. Crie a pasta `barbers` e suba `mauri.webp` e `alvaro.webp` (quadradas, ≥ 400 px).
3. Clique no arquivo → **Get URL** → copie.
4. Peça ao Claude: *"atualize a foto do Mauri para <URL>"* (ele roda `update public.barbers set photo_url = '<URL>' where name = 'Mauri';`).
5. **Deu certo se** a foto aparece no passo "Com quem?" (pode levar até 60 s por causa do cache).

---

## G — Vercel ✅ (já feito)

- Projeto `estudio-e-agenda` ligado ao repositório `GuTorelliImpacta/studioe`, framework Next.js, região de funções **gru1** (`vercel.json`).
- **Produção pública**: qualquer pessoa abre o link sem login da Vercel.
- **Previews protegidos**: deploys de teste (branches, PRs) pedem login da Vercel, porque usam o mesmo banco de produção.
- Variáveis (Settings → Environment Variables):

| Variável | Valor |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://zotpiebxtrodbobefzbt.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_…` (Supabase → Project Settings → API Keys) |
| `NEXT_PUBLIC_SITE_URL` | `https://estudio-e-agenda.vercel.app` |
| `NEXT_PUBLIC_DEFAULT_SLUG` | `estudio-e` |

**Domínio próprio** (ex.: `agenda.tosslab.com.br`):
1. Vercel → projeto → **Settings → Domains → Add** → digite o domínio.
2. No painel do seu provedor de DNS, crie o registro **CNAME** que a Vercel mostrar (normalmente `cname.vercel-dns.com`).
3. Troque `NEXT_PUBLIC_SITE_URL` para o domínio novo e faça **Redeploy**. Atualize também o Site URL do Supabase (E3).

**Branch de produção:** hoje o deploy de produção veio da branch `claude/festive-gates-vhgz1r`. Depois de fazer o merge na `main`, a Vercel passa a publicar sozinha a cada push na `main` (Settings → Git → Production Branch = `main`).

---

## H — Checklist do primeiro uso 🧑

- [ ] Ligar o login anônimo (E1) e subir o limite (E2).
- [ ] Entrar no painel: `/estudio-e/painel` com o e-mail e a senha provisória → trocar a senha.
- [ ] Pelo celular, abrir `/estudio-e` → **Agendar horário** → escolher serviço, barbeiro, dia, hora → WhatsApp + nome + senha → **Confirmar**.
- [ ] Com o painel aberto na **Agenda**, o agendamento aparece sozinho em até 3 s.
- [ ] Em **Meus horários**, desmarcar (só até 3h antes).
- [ ] No painel, tocar num horário livre → **Bloquear horário** → ver que ele some da página pública; depois **Desbloquear**.
- [ ] O botão do WhatsApp abre o (11) 98846-2655.
- [ ] Mandar o link num chat do WhatsApp e ver a prévia com o logo.
- [ ] **Apagar os testes**: peça ao Claude *"rode o limpa-dados-teste"* ou, no painel, use Clientes → cliente de teste → "Apagar dados pessoais".

---

## I — Operação do dia a dia

Mudanças de regra são feitas no **SQL Editor**, sempre dentro de `begin … commit` (se algo sair errado, rode `rollback` em vez de `commit`).

**Mudar preço** (vale só para agendamentos novos; os antigos guardam o preço da época):
```sql
begin;
update public.services set price_cents = 5500 where code = 'corte';
select code, price_cents from public.services;
commit;
```

**Mudar o prazo para desmarcar (horas) ou a antecedência mínima (minutos):**
```sql
begin;
update public.barbershops set cancel_min_hours = 2, min_lead_minutes = 60 where slug = 'estudio-e';
commit;
```

**Mudar o expediente** (weekday: 0=domingo … 6=sábado):
```sql
begin;
-- sábado das 10h às 16h para os dois
update public.working_hours set start_time = '10:00', end_time = '16:00' where weekday = 6;
-- abrir domingo para o Álvaro
insert into public.working_hours (barber_id, weekday, start_time, end_time)
select id, 0, '11:00', '15:00' from public.barbers where name = 'Álvaro';
commit;
```

**Outras regras** (mesmo jeito, tabela `barbershops`): `booking_window_days` (janela, 30), `max_active_bookings` (máx. por cliente, 2), `lapsed_client_days` (sumido, 45).

A página pública lê essas configurações com cache de 60 s.

**Logs:** Supabase → **Logs** (Postgres, Auth, API) — ou peça ao Claude *"veja os logs do Supabase da última hora"*. Na Vercel: projeto → **Logs**.

---

## J — Backups

**Plano Pro:** Supabase → **Database → Backups** → escolha o dia → **Restore**.

**Plano Free (hoje):** o workflow `.github/workflows/backup.yml` roda todo dia às 06:00 UTC e guarda o dump por 30 dias.
1. 🧑 Pegue a connection string: Supabase → **Connect** (topo) → "Session pooler" → copie a URI e troque `[YOUR-PASSWORD]` pela senha do banco.
2. 🧑 GitHub → repositório → **Settings → Secrets and variables → Actions → New repository secret** → nome `SUPABASE_DB_URL`, valor = a URI.
3. 🧑 GitHub → **Actions → "Backup diário do banco" → Run workflow** para testar. **Deu certo se** o run fica verde e aparece um artifact `backup-…`.
4. **Restaurar:** baixe o artifact (zip), descompacte e rode, num projeto novo/limpo:
   ```bash
   psql "<URI do projeto de destino>" -f roles-AAAAMMDD-HHMM.sql
   psql "<URI do projeto de destino>" -f schema-AAAAMMDD-HHMM.sql
   psql "<URI do projeto de destino>" -f data-AAAAMMDD-HHMM.sql
   ```

---

## K — Atualizações

1. 🤖 Toda mudança de banco vira um arquivo novo em `supabase/migrations/` (nunca editar um já aplicado).
2. 🤖 Aplica primeiro no **dev** (`apply_migration`), roda advisors e testes, depois no **prod**.
3. 🤖 Confere com `list_migrations` que dev e prod têm a mesma lista.
4. 🤖 Gera os tipos de novo (`generate_typescript_types`) em `src/lib/supabase/database.types.ts`.
5. O código vai por Pull Request; o CI roda lint, typecheck e testes. No merge da `main`, a Vercel publica sozinha.

**Testes:**
- SQL: cole `supabase/tests/001_dominio.sql` no SQL Editor → deve terminar com o erro `ALL_TESTS_PASSED` (de propósito, para nada ficar gravado).
- Unitários: `npm test`.
- Integração (precisa do login anônimo ligado): `npm run test:integration`. Depois rode `supabase/tests/limpa-dados-teste.sql`.

---

## Segurança

Ver [`docs/SECURITY.md`](SECURITY.md): o que protegemos, como, testes e pendências.

## L — Problemas comuns

| Sintoma | Causa provável | Solução |
|---|---|---|
| "permission denied for function …" | Falta `grant execute` para `anon`/`authenticated` | Peça ao Claude para conferir os grants da função (seção 11.5 da spec). |
| Lista de horários vazia em todos os dias | Expediente (`working_hours`) vazio, seed não rodou, ou fuso errado | Rode a consulta da parte D; confira `select * from working_hours`; `timezone` da barbearia deve ser `America/Sao_Paulo`. |
| "O agendamento está temporariamente indisponível" | Login anônimo desligado | Parte E1. |
| 429 / "Muitas tentativas" no passo do WhatsApp | Limite de usuários anônimos por IP | Parte E2 (subir para 100/h). |
| O painel não atualiza sozinho | Policy de `realtime.messages` ou sessão sem `setAuth` | Recarregue o painel; peça ao Claude para conferir a policy "painel ouve a propria agenda". |
| Site fora do ar / erro 500 e Supabase "Paused" | Projeto Free pausou por inatividade | Supabase → projeto → **Restore project**. Considere o plano Pro. |
| Erro de CORS/CSP no console do navegador | Domínio fora do Site URL, ou CSP sem o `supabase.co` | Ajuste a parte E3; a CSP é montada a partir de `NEXT_PUBLIC_SUPABASE_URL` em `next.config.ts`. |
| Login do painel diz "sem acesso" | Usuário não está em `shop_members` | Parte E4, passo 3. |
| Cliente esqueceu a senha | — | **Confirme que o pedido veio do WhatsApp do próprio cliente.** Painel → Agenda ou Clientes → cliente → **Liberar nova senha** → **Mandar código no WhatsApp**. Ele digita o código (vale 7 dias) e cria a senha nova. |
| Cliente de encaixe quer usar o site | Conta sem senha precisa de código | Painel → Clientes → cliente → **Gerar código de ativação** → mandar no WhatsApp. |
| "Muitas tentativas" para vários clientes ao mesmo tempo | Limite por IP (muita gente no mesmo Wi-Fi) | Espere 1 hora, ou peça ao Claude para conferir `private.rate_limits`. |
| Painel volta para o login pedindo código | 2º fator ativo e sessão sem ele | Digite o código do app autenticador. |
