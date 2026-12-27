# AgendaFácil — API

API REST do AgendaFácil (Projeto Integrador II). Atende a interface do repositório `projetoagendafacil-ui`.

## Tecnologias

| Tecnologia | Uso | Por quê |
|---|---|---|
| Node.js 20+ e Express | Servidor HTTP e rotas REST | Mesma linguagem do front; poucas dependências |
| PostgreSQL (`pg`) | Persistência | Roda no Render; o sistema de arquivos gratuito do Render é efêmero, então SQLite perderia os dados |
| JWT (`jsonwebtoken`) | Autenticação por token Bearer | API sem sessão no servidor |
| bcryptjs | Hash das senhas | Senhas nunca ficam em texto puro |
| cors / dotenv | Origens permitidas e variáveis de ambiente | Front na Vercel e API no Render têm domínios diferentes |
| `node:test` | Testes automatizados | Já vem no Node, sem biblioteca extra |
| Render + Vercel | Hospedagem da API e do front | Deploy a partir do GitHub |

## Rodando localmente

```bash
npm install
cp .env.example .env        # ajuste DATABASE_URL e JWT_SECRET
npm run seed                # opcional: cria usuários e serviços de demonstração
npm start                   # http://localhost:3000/api/saude
npm test                    # testes do cálculo de horários e validações
```

Postgres local rápido: `docker run -e POSTGRES_PASSWORD=senha -p 5432:5432 -e POSTGRES_DB=agendafacil postgres`.
As tabelas são criadas automaticamente na primeira execução (`src/schema.sql`).

Demonstração (após `npm run seed`): prestador `lays@studiolayskarla.com`, cliente `juliana@email.com`, senha `123456`.
Não rode o seed em um ambiente publicado de verdade: essas credenciais são públicas.

## Endpoints

Erros sempre voltam como `{ "erro": "mensagem" }` e, quando o problema está em um campo do formulário, com `{ "erro": "mensagem", "campo": "email" }`. Exceto login e cadastro, todas as rotas exigem `Authorization: Bearer <token>`.

| Cartão | Método e rota | Perfil |
|---|---|---|
| US01, US02 | `POST /api/auth/registrar` | público |
| US03 | `POST /api/auth/login` | público |
| US04 | `GET /api/disponibilidade/:idPrestador`, `POST /api/disponibilidade`, `DELETE /api/disponibilidade/:id` | leitura: todos; escrita: prestador |
| US05 | `POST /api/servicos`, `DELETE /api/servicos/:id`; `GET /api/prestadores`, `GET /api/prestadores/:id/servicos` | prestador (escrita) |
| US06 | `GET /api/agendamentos/horarios-disponiveis?idPrestador&idServico&data` | todos |
| US07 | `POST /api/agendamentos` | cliente |
| US08 | `PUT /api/agendamentos/:id/cancelar` | cliente e prestador |
| US09 | `PUT /api/agendamentos/:id/remarcar` `{ data, hora }` | cliente |
| US10, US11 | `GET /api/notificacoes` (geradas ao agendar, cancelar e remarcar) | todos |
| US12 | `GET /api/dashboard/prestador` | prestador |
| US13 | usa `GET /api/agendamentos/meus` (o relatório é montado na interface) | prestador |
| extra | `PUT /api/agendamentos/:id/status` `{ status: "concluido" \| "faltou" }` | prestador |

Regras principais: o horário só é oferecido se estiver dentro da disponibilidade do prestador, não conflitar com agendamento confirmado e não já ter passado; a criação e a remarcação travam o prestador durante a verificação para impedir dois clientes no mesmo horário.

## Integração com o front-end e segurança

**CORS (API-10).** O navegador bloqueia respostas de uma origem diferente da página (protocolo + domínio + porta). A API declara quais origens confia em `CORS_ORIGIN` (várias separadas por vírgula, por exemplo `http://localhost:5500,https://agendafacil.vercel.app`). Vazio libera qualquer origem, só para desenvolvimento (em produção a API não sobe com `CORS_ORIGIN` vazio). Métodos liberados: GET, POST, PUT, DELETE e OPTIONS; cabeçalhos: `Content-Type` e `Authorization`; o resultado do preflight pode ser guardado por 10 minutos. Veja `src/server.js`.

**Senhas com BCrypt (API-11).** O cadastro grava só o hash (`bcryptjs`, custo 10) em `usuarios.senha_hash`; o login compara a senha enviada com o hash. Como o BCrypt embute um *salt* aleatório, duas pessoas com a mesma senha têm hashes diferentes. Nenhuma resposta da API devolve senha nem hash (`src/usuario.js`, coberto por teste). Para conferir no banco:

```bash
npm run verificar-hash
```

ou, no pgAdmin (Query Tool no banco `agendafacil`):

```sql
SELECT id, email, LEFT(senha_hash, 7) AS prefixo, LENGTH(senha_hash) AS tamanho FROM usuarios;
```

O prefixo deve ser `$2a$10` (ou `$2b$10`) e o tamanho 60.

**Erro padronizado (API-13).** Toda falha sai como `{ "erro": "..." }`, com `campo` quando há um campo inválido (`nome`, `email`, `senha`, `telefone`, `nomeNegocio`, `preco`, `duracaoMin`, `diaSemana`, `horaInicio`, `horaFim`, `data`, `hora`). A interface usa esse campo para destacar o input certo.

## Segurança com JWT (API-14 e API-15)

A API é **stateless**: não guarda sessão na memória nem no banco. Depois do login, toda a informação que prova quem é o usuário vai dentro de um token JWT, no cabeçalho `Authorization: Bearer <token>`. Qualquer instância da API consegue validá-lo apenas com a chave secreta, o que permite subir várias instâncias sem derrubar a sessão do usuário.

| Parte do token | Conteúdo neste projeto |
|---|---|
| Header | algoritmo `HS256` (fixado na assinatura e na validação, o que barra tokens com `alg: none`) |
| Payload | `id`, `tipo` (cliente ou prestador), `nome`, `iat` (emissão), `exp` (vencimento) e `iss` (`agendafacil-api`). Nunca senha nem hash |
| Signature | HMAC-SHA256 do header + payload com `JWT_SECRET` |

- **Autenticação:** `POST /api/auth/login` confere a senha com BCrypt e devolve o token, com validade definida em `JWT_EXPIRES_IN` (padrão `24h`). Código em `src/token.js` (gera e valida) e `src/auth.js` (`autenticar`).
- **Autorização:** `src/politicas.js` concentra, em uma única lista, a política de cada endpoint: público, qualquer usuário logado ou apenas um perfil. O filtro global `controleDeAcesso` (`src/auth.js`) aplica essa lista a todas as requisições para `/api` antes de chegarem às rotas. Rota que não está na lista exige, no mínimo, um token válido (negado por padrão). Cada rota ainda confere o perfil por conta própria (`exigirTipo`), como segunda barreira.
- **Respostas:** token ausente, inválido ou vencido gera `401`; perfil sem permissão gera `403`; os dois no formato `{ "erro": "..." }`.
- **Testes:** `test/politicas.test.js` (inclui uma checagem de que toda rota declarada em `src/routes` tem política) e `test/token.test.js` (token adulterado, assinado com outra chave, expirado e com algoritmo `none` são recusados). No Postman, a pasta "6 - Segurança JWT (Aula 5)" repete esses ataques contra a API rodando.

| Política | Endpoints |
|---|---|
| Públicos | `GET /api/saude`, `POST /api/auth/registrar`, `POST /api/auth/login` |
| Qualquer usuário logado | listar prestadores e seus serviços, ver disponibilidade, horários livres, `meus` agendamentos, cancelar, notificações |
| Somente cliente | `POST /api/agendamentos`, `PUT /api/agendamentos/:id/remarcar` |
| Somente prestador | criar/remover serviço e disponibilidade, `PUT /api/agendamentos/:id/status`, `GET /api/dashboard/prestador` |

## Configuração por ambiente (API-16)

Seguindo o 12-Factor App, o **mesmo código** roda em desenvolvimento e em produção; só mudam as variáveis de ambiente.

| Ambiente | Onde ficam as variáveis | Modelo |
|---|---|---|
| Desenvolvimento | arquivo `.env` (não vai para o GitHub) | `.env.example` |
| Produção (Render) | painel do Render, em Environment | `.env.production.example` (só documentação, sem valores) |

Variáveis: `NODE_ENV`, `PORT` (o Render define), `DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `CORS_ORIGIN` e `APP_TZ`. Em produção a API **se recusa a subir** se `JWT_SECRET` tiver menos de 32 caracteres ou se `CORS_ORIGIN` estiver vazio ou for `*` (`src/config.js`, com testes em `test/config.test.js`). Banco: PostgreSQL local em desenvolvimento e PostgreSQL gerenciado do Render em produção, ambos pela mesma variável `DATABASE_URL`.

## Testando com o Postman (API-12)

1. Suba a API (`npm start`).
2. No Postman: **Import** e escolha `postman/AgendaFacil.postman_collection.json`.
3. Confira as variáveis da coleção: `baseUrl` (`http://localhost:3000/api`) e `origemFront` (a origem da UI, por exemplo `http://localhost:5500`). Se a API estiver com `CORS_ORIGIN` preenchido, mude `corsRestrito` para `true`.
4. Abra a coleção, clique em **Run** e execute tudo, na ordem. Cada execução cria usuários novos e remove o que criou.

A coleção tem 54 requisições, cada uma com testes de status code. Ela verifica, entre outros pontos: respostas 2xx, 400, 401, 403, 404 e 409; o formato `{ erro, campo }`; **que nenhuma resposta contém senha ou hash**; o preflight de CORS; o conflito de horário; a remarcação, o cancelamento e as notificações geradas.

## Scripts

| Comando | O que faz |
|---|---|
| `npm start` | sobe a API |
| `npm run seed` | cria dados de demonstração |
| `npm test` | testes automatizados (horários livres, validações, usuário público, erro padronizado) |
| `npm run verificar-hash` | confere que as senhas no banco estão em formato BCrypt |

## Deploy no Render (API-17)

Pré-requisito: o código da API no GitHub (`projetoagendafacil-api`). Este projeto usa Node.js, que o Render executa nativamente; por isso **não precisa de Dockerfile** (ele só é necessário para Java/Spring Boot).

1. **Banco:** no Render, **New + → PostgreSQL**. Nome `agendafacil-db`, plano *Free*, a mesma região do serviço da API. Quando ficar *Available*, copie a **Internal Database URL**.
2. **Serviço:** **New + → Web Service**, conecte o repositório da API e preencha:
   - Runtime: `Node`
   - Build Command: `npm install`
   - Start Command: `npm start`
   - Instance Type: `Free`
   - Health Check Path: `/api/saude`
3. **Environment** (valores do modelo `.env.production.example`):
   - `NODE_ENV` = `production`
   - `NODE_VERSION` = `20`
   - `DATABASE_URL` = a Internal Database URL do passo 1
   - `JWT_SECRET` = texto aleatório com 32 ou mais caracteres
   - `JWT_EXPIRES_IN` = `24h`
   - `CORS_ORIGIN` = endereço da UI na Vercel, sem barra no final (veja o README da UI)
   - `APP_TZ` = `America/Sao_Paulo`
4. **Create Web Service.** Quando aparecer *Live*, abra `https://SEU-SERVICO.onrender.com/api/saude`: deve responder `{"status":"ok"}`. As tabelas são criadas automaticamente na primeira inicialização.
5. **Dados de demonstração (opcional):** o plano gratuito não tem terminal. Para criar os usuários de demonstração, rode na sua máquina, apontando para o banco do Render pela **External Database URL**:
   ```bash
   DATABASE_URL="<External Database URL>" npm run seed
   ```
   No PowerShell: `$env:DATABASE_URL="<External Database URL>"; npm run seed`. Atenção: a senha desses usuários (`123456`) é pública; para o MVP de produção prefira cadastrar contas pela própria tela.
6. Se mudar `CORS_ORIGIN` depois, o Render reinicia o serviço sozinho.

Plano gratuito: o serviço dorme após 15 minutos sem uso (o primeiro acesso depois disso demora cerca de 1 minuto) e o PostgreSQL gratuito do Render expira 30 dias após a criação. Confira as condições atuais no site do Render.

## Fluxo de versionamento sugerido

Uma branch por cartão do Trello (`feat/us06-horarios-disponiveis`), commits pequenos, Pull Request revisado por outro integrante e só então o cartão vai de "Em Revisão" para "Concluído".
