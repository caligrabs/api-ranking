// Banco PRÓPRIO do ranking. Nenhuma tabela de usuários aqui — só "pontuacoes".
const { Pool } = require('pg');

const pool = new Pool({ connectionString: process.env.RANKING_DATABASE_URL });

// Registra os pontos de uma questão. Um jogador só pontua uma vez por questão
// (UNIQUE no banco): reenvios não duplicam pontos.
async function registrarPontuacao({ usuarioId, questao, pontos, dificuldade }) {
    const insercao = await pool.query(
        `INSERT INTO pontuacoes (usuario_id, questao_numero, pontos, dificuldade)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (usuario_id, questao_numero) DO NOTHING
         RETURNING pontos`,
        [usuarioId, questao, pontos, dificuldade]
    );
    const inserido = insercao.rows.length === 1;

    let pontosRegistrados;
    if (inserido) {
        pontosRegistrados = insercao.rows[0].pontos;
    } else {
        const existente = await pool.query(
            'SELECT pontos FROM pontuacoes WHERE usuario_id = $1 AND questao_numero = $2',
            [usuarioId, questao]
        );
        pontosRegistrados = existente.rows[0]?.pontos;
    }

    const total = await pool.query(
        'SELECT COALESCE(SUM(pontos), 0)::int AS total FROM pontuacoes WHERE usuario_id = $1',
        [usuarioId]
    );
    return { inserido, pontos: pontosRegistrados, pontuacaoTotal: total.rows[0].total };
}

// Ranking geral (ou por período, se "desde" for informado): soma dos pontos por jogador,
// do maior para o menor. Empates dividem a mesma posição.
async function selectRanking(limite, desde = null) {
    const sql = `SELECT RANK() OVER (ORDER BY SUM(pontos) DESC)::int AS posicao,
                        usuario_id,
                        SUM(pontos)::int AS pontuacao_total
                 FROM pontuacoes
                 WHERE $2::timestamptz IS NULL OR registrado_em >= $2
                 GROUP BY usuario_id
                 ORDER BY pontuacao_total DESC, usuario_id ASC
                 LIMIT $1`;
    const res = await pool.query(sql, [limite, desde]);
    return res.rows;
}

// Total e posição de um jogador no período (undefined se não pontuou nele).
async function selectRankingUsuario(usuarioId, desde = null) {
    const sql = `WITH totais AS (
                     SELECT usuario_id,
                            SUM(pontos)::int AS pontuacao_total,
                            RANK() OVER (ORDER BY SUM(pontos) DESC)::int AS posicao
                     FROM pontuacoes
                     WHERE $2::timestamptz IS NULL OR registrado_em >= $2
                     GROUP BY usuario_id
                 )
                 SELECT pontuacao_total, posicao FROM totais WHERE usuario_id = $1`;
    const res = await pool.query(sql, [usuarioId, desde]);
    return res.rows[0];
}

module.exports = { pool, registrarPontuacao, selectRanking, selectRankingUsuario };
