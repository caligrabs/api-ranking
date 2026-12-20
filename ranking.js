const express = require('express');
const db = require('./db');
const { carregarPontosPorDificuldade } = require('./pontosConfig');
const { buscarQuestao, normalizarBaseUrl, ErroQuestoes } = require('./questoesClient');

const QUESTAO_MAX = 2147483647;
const LIMITE_PADRAO = 50;
const LIMITE_MAXIMO = 100;
const MS_POR_DIA = 24 * 60 * 60 * 1000;

function nomeJogador(id) {
    return `Jogador #${id}`;
}

function usuarioIdDoToken(req) {
    const sub = typeof req.user?.sub === 'number' ? String(req.user.sub) : req.user?.sub;
    return typeof sub === 'string' && /^[1-9]\d{0,17}$/.test(sub) ? sub : null;
}

// Converte ?periodo=semana ou ?dias=30 em uma data "desde" (ou null = ranking geral, sem filtro).
// Erro de validação: lança {status: 400, mensagem}.
function resolverDesde(query) {
    if (query.periodo !== undefined) {
        if (query.periodo !== 'semana') {
            throw { status: 400, mensagem: 'periodo só aceita o valor "semana" (ou use ?dias=N)' };
        }
        return new Date(Date.now() - 7 * MS_POR_DIA);
    }
    if (query.dias !== undefined) {
        if (typeof query.dias !== 'string' || !/^\d{1,4}$/.test(query.dias) || Number(query.dias) < 1) {
            throw { status: 400, mensagem: 'dias deve ser um inteiro positivo' };
        }
        return new Date(Date.now() - Number(query.dias) * MS_POR_DIA);
    }
    return null;
}

function createRankingRouter({
    requireAuth,
    pontos = carregarPontosPorDificuldade(),
    questoesApiUrl = normalizarBaseUrl(process.env.QUESTOES_API_URL)
}) {
    const router = express.Router();

    if (!questoesApiUrl) {
        console.warn('[ranking] QUESTOES_API_URL não configurado: POST /ranking/pontuacao responderá 503.');
    }

    // Registrar pontos de uma questão acertada
    router.post('/pontuacao', requireAuth, async (req, res, next) => {
        try {
            const usuarioId = usuarioIdDoToken(req);
            if (!usuarioId) return res.status(401).json({ error: 'Token inválido' });

            const corpo = req.body !== null && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
            const questao = corpo.questao;

            if (!Number.isSafeInteger(questao) || questao < 1 || questao > QUESTAO_MAX) {
                return res.status(400).json({ error: 'questao deve ser um número inteiro positivo' });
            }
            if (corpo.pontos !== undefined && !Number.isInteger(corpo.pontos)) {
                return res.status(400).json({ error: 'pontos, se enviado, deve ser um número inteiro' });
            }
            if (!questoesApiUrl) {
                return res.status(503).json({ error: 'Pontuação ainda não configurada no servidor' });
            }

            let dadosQuestao;
            try {
                dadosQuestao = await buscarQuestao(questoesApiUrl, questao);
            } catch (error) {
                if (error instanceof ErroQuestoes) {
                    console.error('[ranking]', error.message);
                    return res.status(502).json({ error: 'Não foi possível validar a questão agora. Tente novamente.' });
                }
                throw error;
            }
            if (!dadosQuestao) return res.status(404).json({ error: 'Questão não encontrada' });

            const pontosDaQuestao = pontos.get(dadosQuestao.dificuldade);
            if (pontosDaQuestao === undefined) {
                console.error(`[ranking] sem pontuação configurada para a dificuldade ${dadosQuestao.dificuldade}`);
                return res.status(503).json({ error: 'Pontuação ainda não configurada para a dificuldade desta questão' });
            }
            if (corpo.pontos !== undefined && corpo.pontos !== pontosDaQuestao) {
                return res.status(422).json({ error: 'Pontuação inválida para esta questão' });
            }

            const resultado = await db.registrarPontuacao({
                usuarioId, questao, pontos: pontosDaQuestao, dificuldade: dadosQuestao.dificuldade
            });

            return res.status(resultado.inserido ? 201 : 200).json({
                message: resultado.inserido ? 'Pontuação registrada' : 'Pontuação desta questão já havia sido registrada',
                questao,
                pontos: resultado.pontos,
                pontuacao_total: resultado.pontuacaoTotal
            });
        } catch (error) {
            return next(error);
        }
    });

    // Ranking geral — ou por período: ?periodo=semana  ou  ?dias=30
    router.get('/', async (req, res, next) => {
        try {
            let limite = LIMITE_PADRAO;
            if (req.query.limite !== undefined) {
                if (typeof req.query.limite !== 'string' || !/^\d{1,3}$/.test(req.query.limite)) {
                    return res.status(400).json({ error: `limite deve ser um inteiro de 1 a ${LIMITE_MAXIMO}` });
                }
                limite = Number(req.query.limite);
                if (limite < 1 || limite > LIMITE_MAXIMO) {
                    return res.status(400).json({ error: `limite deve ser um inteiro de 1 a ${LIMITE_MAXIMO}` });
                }
            }
            let desde;
            try { desde = resolverDesde(req.query); }
            catch (e) { return res.status(e.status).json({ error: e.mensagem }); }

            const linhas = await db.selectRanking(limite, desde);
            return res.json({
                periodo: desde ? desde.toISOString() : null,
                ranking: linhas.map((linha) => ({
                    posicao: linha.posicao,
                    jogador: nomeJogador(linha.usuario_id),
                    pontuacao_total: linha.pontuacao_total
                }))
            });
        } catch (error) {
            return next(error);
        }
    });

    // Pontuação e posição do jogador autenticado (aceita os mesmos filtros de período)
    router.get('/me', requireAuth, async (req, res, next) => {
        try {
            const usuarioId = usuarioIdDoToken(req);
            if (!usuarioId) return res.status(401).json({ error: 'Token inválido' });

            let desde;
            try { desde = resolverDesde(req.query); }
            catch (e) { return res.status(e.status).json({ error: e.mensagem }); }

            const linha = await db.selectRankingUsuario(usuarioId, desde);
            return res.json({
                jogador_id: Number(usuarioId),
                jogador: nomeJogador(usuarioId),
                periodo: desde ? desde.toISOString() : null,
                pontuacao_total: linha ? linha.pontuacao_total : 0,
                posicao: linha ? linha.posicao : null
            });
        } catch (error) {
            return next(error);
        }
    });

    return router;
}

module.exports = { createRankingRouter };
