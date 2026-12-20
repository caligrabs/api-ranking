require('dotenv').config();
const express = require('express');
const jwt = require('jsonwebtoken');
const { rateLimit } = require('express-rate-limit');
const { createRankingRouter } = require('./ranking');

const port = Number(process.env.PORT) || 3001;
const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret) {
    throw new Error('JWT_SECRET não está configurado (peça o mesmo valor usado pela API de login)');
}

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '10kb' }));

// Mesma política de taxa da API de login, para não sobrecarregar o servidor.
const limiteGeral = rateLimit({ windowMs: 15 * 60 * 1000, limit: 300, standardHeaders: true, legacyHeaders: false });
app.use(limiteGeral);

// Verifica o MESMO token que a API de login emite (mesmo segredo, emissor e algoritmo).
// Isso é o único acoplamento com a outra equipe: nenhum acesso ao banco deles.
function requireAuth(req, res, next) {
    const authorization = req.headers.authorization;
    if (!authorization?.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Autenticação necessária' });
    }
    try {
        req.user = jwt.verify(authorization.slice(7), jwtSecret, { issuer: 'auth-api', algorithms: ['HS256'] });
        return next();
    } catch {
        return res.status(401).json({ error: 'Token inválido ou expirado' });
    }
}

app.get('/health', (req, res) => res.json({ status: 'ok' }));
app.use('/ranking', createRankingRouter({ requireAuth }));

app.use((error, req, res, next) => {
    if (error instanceof SyntaxError && error.status === 400 && 'body' in error) {
        return res.status(400).json({ error: 'JSON inválido' });
    }
    console.error(error);
    return res.status(500).json({ error: 'Erro interno do servidor' });
});

if (require.main === module) {
    app.listen(port, () => {
        console.log(`Ranking (standalone) iniciado na porta ${port}`);
    });
}

module.exports = app;
