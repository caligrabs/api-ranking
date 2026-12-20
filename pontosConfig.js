// Tabela dificuldade -> pontos. Padrão: 1=fácil=10, 2=médio=20, 3=difícil=30.
// Pode ser trocada sem mudar código, via PONTOS_POR_DIFICULDADE no .env.
const PONTOS_MAXIMO = 1000;
const PADRAO = '{"1": 10, "2": 20, "3": 30}';

function carregarPontosPorDificuldade(bruto = process.env.PONTOS_POR_DIFICULDADE || PADRAO) {
    let dados;
    try {
        dados = JSON.parse(bruto);
    } catch {
        throw new Error('PONTOS_POR_DIFICULDADE não é um JSON válido');
    }
    if (dados === null || typeof dados !== 'object' || Array.isArray(dados) || Object.keys(dados).length === 0) {
        throw new Error('PONTOS_POR_DIFICULDADE deve ser um objeto, ex.: {"1": 10, "2": 20, "3": 30}');
    }
    const tabela = new Map();
    for (const [dificuldade, pontos] of Object.entries(dados)) {
        if (!/^[1-9]\d{0,3}$/.test(dificuldade)) {
            throw new Error(`PONTOS_POR_DIFICULDADE: dificuldade inválida "${dificuldade}"`);
        }
        if (!Number.isInteger(pontos) || pontos < 1 || pontos > PONTOS_MAXIMO) {
            throw new Error(`PONTOS_POR_DIFICULDADE: pontos da dificuldade ${dificuldade} devem ser inteiros de 1 a ${PONTOS_MAXIMO}`);
        }
        tabela.set(Number(dificuldade), pontos);
    }
    return tabela;
}

module.exports = { carregarPontosPorDificuldade, PONTOS_MAXIMO };
