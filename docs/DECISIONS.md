# Decisões e desvios da spec

Registro das escolhas feitas onde a spec não especificava, ou onde foi preciso desviar.

| # | Decisão | Motivo |
|---|---|---|
| 1 | **Um projeto Supabase só (`estudio-e-prod`, sa-east-1)**, sem `estudio-e-dev` por enquanto. | Plano Free tem limite de projetos ativos; o projeto antigo `estudio-e` tinha um esquema anterior conflitante e o Gustavo escolheu criar um projeto novo. Os testes SQL rodam dentro de transação com rollback e os de integração limpam os próprios dados. Criar o dev depois é só repetir as migrations (ver SETUP, parte K). |
| 2 | **Migration 11 (`rpcs_invoker_wrappers`)**: as implementações `security definer` ficam em `private` (fora da API) e o `public` tem invólucros `security invoker` com o mesmo nome e assinatura. | Zera os WARN `anon/authenticated_security_definer_function_executable` do advisor (critério de aceite 11), sem mudar o contrato das RPCs. A checagem de `is_shop_member`/`current_client_id` continua dentro das implementações. |
| 3 | `client_check_phone` devolve **JSON** `{status, name?}` em vez de texto puro. | O passo "Bem-vindo! Crie sua senha" precisa do nome já preenchido para clientes criados por encaixe (`needs_pin`). O nome só volta nesse caso. |
| 4 | `client_login` com `needs_pin` também devolve o nome. | Mesmo motivo do item 3. |
| 5 | Erros novos: `consent_required`, `invalid_name`, `outside_working_hours`, `invalid_barber`, `invalid_service`, `not_cancellable`, `too_early`, `invalid_range`, `forbidden`. | Validações que a spec descreve sem nomear o código. Todos com SQLSTATE `PTxxx`. |
| 6 | `admin_create_block` com dia inteiro **apaga bloqueios menores** já existentes no período antes de inserir. | Evita erro de sobreposição quando o barbeiro já tinha bloqueado um horário e depois bloqueia o dia. Agendamentos de clientes continuam gerando `block_conflict`, com a lista em `details`. |
| 7 | Encaixe pelo painel **não muda o nome** de um cliente que já existe com aquele telefone. | O nome dado pelo próprio cliente prevalece; dá pra editar em Clientes. |
| 8 | "Agendados à frente" e os demais KPIs consideram agendamentos **cujo início está no período**. | Interpretação mais simples e consistente para a variação contra o período anterior. |
| 9 | Rotas em uma árvore só `src/app/[slug]/…` (sem os grupos `(public)`/`(panel)`), com o guard do painel no grupo `painel/(app)`. | O login (`/painel/entrar`) precisa ficar fora do layout protegido para não entrar em loop de redirecionamento. |
| 10 | Datas exibidas com `Intl.DateTimeFormat` (fuso `America/Sao_Paulo`) em vez de `date-fns`. | Menos JS no navegador; a grade oficial continua calculada no banco. São Paulo não tem horário de verão desde 2019, então `localToIso` usa `-03:00`; se voltar a ter, ajustar `src/lib/domain/format.ts`. |
| 11 | **Logo e ícones** desenhados em SVG (`public/brand/logo-estudio-e.svg`) e PNGs gerados a partir dele. | Os arquivos de marca citados na seção 2 não vieram junto com a spec. Trocar pelos oficiais é só substituir os arquivos em `public/brand/` mantendo os nomes. |
| 12 | `--pole-blue-light` e `--barber-1` passaram de `#4C74C0` para **`#5A82CE`**. | `#4C74C0` dá 4,2:1 sobre `#0E0E0E` (falha AA para texto). `#5A82CE` dá 5,0:1. A paleta dos barbeiros foi validada para daltonismo (ΔE 19,1). |
| 13 | Usuário admin criado **por SQL** (com "auto confirm") com senha provisória, em vez de pelo dashboard. | Pedido do Gustavo para colocar no ar já testável. **Trocar a senha no primeiro acesso** (SETUP, parte E). |
| 14 | Vercel **sem Deployment Protection** (sem login da Vercel). | Pedido explícito: site acessível sem autenticação. O painel continua protegido pelo login do Supabase + `shop_members`. |
| 15 | Painel: "Marcar falta" só aparece depois do início; "Desmarcar" e "Enviar lembrete" só antes do início. | Regras da seção 4 refletidas na UI (o banco também valida). |
| 16 | Sem Playwright e2e no repositório nesta entrega; os fluxos foram verificados no navegador contra produção e por testes SQL + integração. | Prioridade foi colocar o produto no ar com o banco testado. Fica como próximo passo. |
| 17 | `next lint` substituído por `eslint .` (flat config). | `next lint` está depreciado. |
| 18 | **Código de ativação de 6 dígitos** para criar senha em conta sem senha (encaixe ou senha liberada). | Antes, quem soubesse o telefone de um cliente de encaixe podia criar a senha e ver/desmarcar os horários dele. |
| 19 | `client_check_phone`/`client_login` **não devolvem mais o nome**. | Evita descobrir o nome de alguém a partir do telefone. Muda a spec (que pedia o nome pré-preenchido). |
| 20 | Gatilho em `auth.users` só aceita e-mails da `private.staff_allowlist`. | Bloqueia cadastro de estranhos por e-mail sem desligar o login anônimo. |
| 21 | **2º fator (TOTP)** para a equipe, exigido pelo banco (AAL2) quando ativado. | Painel expõe telefones e histórico; senha sozinha é pouco. |
| 22 | Canal `slots:<barbearia>` virou **privado** (todos ouvem, ninguém envia). | Em canal público qualquer um podia mandar `slots_changed` falso para os clientes. |
| 23 | CSP com **nonce** no middleware; todas as páginas ficaram dinâmicas. | Remove `unsafe-inline` de scripts. Custo: sem HTML estático (já eram quase todas dinâmicas). |
| 24 | Limites de uso também **por IP** (cabeçalho do gateway do Supabase). | Limite só por sessão era contornável criando sessões novas. Valores folgados por causa de CGNAT. |
| 25 | Bloqueio do PIN conta bloqueios numa janela de **7 dias** (era 24h). | Mais difícil de ir tentando aos poucos. |
| 26 | Retenção LGPD: anonimização automática após **24 meses** sem horário; auditoria por 12 meses. | Spec não definia prazo. |
| 27 | `postcss` forçado para 8.5.34 via `overrides`; `vitest` 5. | Vulnerabilidades do `npm audit` (o `next` 15 fixa uma versão antiga do postcss). |
