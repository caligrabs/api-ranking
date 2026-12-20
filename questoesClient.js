// Consulta a API de questões (Python) para obter a dificuldade de uma questão.
// É a fonte confiável do servidor: o cliente nunca informa dificuldade nem pontos.
class ErroQuestoes extends Error {}

function normalizarBaseUrl(valor) {
    if (typeof valor !== 'string' || valor.trim() === '') return null;
    let url;
    try { url = new URL(valor.trim()); } catch { throw new Error('QUESTOES_API_URL não é uma URL válida'); }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('QUESTOES_API_URL deve começar com http:// ou https://');
    return url.toString().replace(/\/+$/, '');
}

async function buscarQuestao(baseUrl, numero, { timeoutMs = 5000 } = {}) {
    let resposta;
    try {
        resposta = await fetch(`${baseUrl}/questao/${numero}`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(timeoutMs) });
    } catch (causa) {
        throw new ErroQuestoes('API de questões indisponível', { cause: causa });
    }
    let corpo = null;
    try { corpo = await resposta.json(); } catch { /* corpo vazio/ não-JSON */ }
    if (resposta.status === 404) {
        if (corpo && typeof corpo.erro === 'string' && /n[ãa]o encontrada/i.test(corpo.erro)) return null;
        throw new ErroQuestoes('API de questões respondeu 404 inesperado');
    }
    if (!resposta.ok) throw new ErroQuestoes(`API de questões respondeu ${resposta.status}`);
    if (!corpo || String(corpo.numero) !== String(numero) || !Number.isInteger(corpo.dificuldade)) {
        throw new ErroQuestoes('Resposta inesperada da API de questões');
    }
    return { numero, dificuldade: corpo.dificuldade };
}

module.exports = { buscarQuestao, normalizarBaseUrl, ErroQuestoes };