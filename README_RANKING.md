# Ranking do Jogo Matemático — versão independente

API de pontuação e ranking com **banco de dados próprio**, separada da API de login/outra equipe.

## 1. A única coisa que depende da outra equipe

**Um valor: o `JWT_SECRET`.** Peça a eles o mesmo valor que a API de login usa (está no `.env` deles) e cole no seu `.env`, na variável `JWT_SECRET`.

Por quê só isso: o token de login (JWT) já carrega o ID do jogador dentro dele, assinado com esse segredo. Com o mesmo segredo, este servidor confirma sozinho que o token é válido e descobre quem é o jogador — **sem nunca acessar o banco deles**. A troca é: você perde a garantia automática de banco de "esse usuário existe" (antes vinha de uma `FOREIGN KEY`); na prática, um token assinado válido já é uma prova forte o bastante.

Se um dia o outro time trocar o `JWT_SECRET` deles, seu servidor para de aceitar tokens até você atualizar o seu `.env` com o novo valor — é só isso que muda entre os dois sistemas.

## 2. Pontuação

Fácil (dificuldade 1) = 10 pontos · Médio (dificuldade 2) = 20 pontos · Difícil (dificuldade 3) = 30 pontos.

Já vem assim por padrão (não precisa configurar nada). Para mudar, edite `PONTOS_POR_DIFICULDADE` no `.env`:
```
PONTOS_POR_DIFICULDADE={"1": 10, "2": 20, "3": 30}
```

## 3. Instalação

1. Crie **seu próprio projeto de banco** (ex.: um projeto Supabase novo, só seu — ou qualquer PostgreSQL). Não é o mesmo banco da API de login.
2. No SQL Editor desse banco, rode `schema.sql` (cria só a tabela `pontuacoes`, sem depender de tabela de usuários).
3. `npm install`
4. `cp .env.example .env` e preencha:
   - `RANKING_DATABASE_URL`: a connection string do SEU banco.
   - `JWT_SECRET`: o valor pedido à outra equipe (item 1).
   - `QUESTOES_API_URL`: endereço da API de questões (Python/Flask).
5. Suba a API de questões, se ainda não estiver rodando.
6. `npm start` (porta padrão: 3001, para não bater com a API de login na 3000).

## 4. Endpoints

Autenticação: `Authorization: Bearer <token>` — o MESMO token que a API de login já emite.

### `POST /ranking/pontuacao`
```bash
curl -X POST http://localhost:3001/ranking/pontuacao \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"questao": 5}'
```
Igual à versão anterior: o jogador vem do token, os pontos vêm do servidor (dificuldade × tabela de pontos). Reenvio da mesma questão não duplica.

### `GET /ranking` — geral ou por período
```bash
curl http://localhost:3001/ranking                      # geral (todo o histórico)
curl http://localhost:3001/ranking?periodo=semana        # ranking semanal (últimos 7 dias)
curl http://localhost:3001/ranking?dias=30               # últimos 30 dias (qualquer período)
curl "http://localhost:3001/ranking?periodo=semana&limite=10"
```
```json
{"periodo": "2026-12-12T00:00:00.000Z", "ranking": [{"posicao":1,"jogador":"Jogador #12","pontuacao_total":230}]}
```
`periodo: null` significa ranking geral (sem filtro de data). Empates dividem a posição.

### `GET /ranking/me` — aceita os mesmos filtros (`?periodo=semana`, `?dias=N`)
```bash
curl "http://localhost:3001/ranking/me?periodo=semana" -H "Authorization: Bearer $TOKEN"
```

### `GET /health`
Verificação simples, sem autenticação — útil para checar se o servidor está no ar.

## 5. Testes

```bash
npm test
```
8 testes automatizados: registro de pontuação (fácil/médio/difícil), autenticação (sem token, segredo errado, emissor errado), reenvio sem duplicar, ranking geral com empate, **ranking por período** (`periodo=semana`, `dias=N`, valores inválidos), questão inexistente, API de questões fora do ar, dados inválidos, e que o ranking não expõe dados sensíveis.

**Limite do que foi testado aqui:** sem PostgreSQL disponível neste ambiente, os testes usam um banco em memória que imita exatamente as regras do `schema.sql` (UNIQUE por usuário+questão, soma e filtro por data). A lógica foi testada; a migração (`schema.sql`) ainda precisa ser executada e conferida no seu banco de verdade.

## 6. Integração com o jogo

**Nenhuma mudança necessária no `ranking_client.py`.** Ele só precisa apontar para a nova URL:
```bash
export RANKING_API_URL=http://localhost:3001   # porta deste servidor, não mais a 3000 do login
```
O cliente Python já foi escrito de forma independente do servidor por trás — ele só faz chamadas HTTP, não importa qual API responde.

## 7. O que mudou desde a versão anterior (integrada)

- Banco próprio (`pontuacoes` sem FK para `usuarios`) em vez de uma tabela dentro do banco do login.
- Projeto Node.js separado, com seu próprio `package.json`, porta e processo (`npm start` independente).
- Autenticação feita checando o token com o `JWT_SECRET` compartilhado, em vez de reusar o `requireAuth` do projeto de login.
- Novo: filtro de período no ranking (`periodo=semana`, `dias=N`), aproveitando a coluna de data que já existia.
- Pontos por dificuldade já vêm com valor padrão (10/20/30), mas continuam configuráveis.

## 8. O que ainda depende de confirmação

| # | Pendência | Efeito enquanto não resolver |
|---|---|---|
| 1 | Verificação de quem realmente acertou a questão (discutido à parte): hoje o servidor confia que o cliente só chama esse endpoint quando o jogador acerta. | Um cliente adulterado pode alegar acertos. |
| 2 | Nome público do jogador: mostra `Jogador #id`, pois não há tabela de apelidos aqui. | Ranking anônimo. |
| 3 | Token expira em 1h e não há renovação automática — decisão de quem fez o login. | Jogador precisa logar de novo depois de 1h. |
