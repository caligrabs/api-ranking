-- Banco PRÓPRIO do ranking — independente do banco da API de login.
-- Rode no SQL Editor do seu projeto Supabase (ou em qualquer PostgreSQL seu).
--
-- Não há FOREIGN KEY para a tabela "usuarios": ela fica em outro banco, de outra equipe.
-- Quem garante que o usuario_id é de um jogador de verdade é o token JWT (assinado com o
-- mesmo JWT_SECRET da API de login) — por isso ele precisa ser compartilhado uma única vez.

CREATE TABLE IF NOT EXISTS public.pontuacoes (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    usuario_id bigint NOT NULL CHECK (usuario_id > 0),
    questao_numero integer NOT NULL CHECK (questao_numero > 0),
    pontos integer NOT NULL CHECK (pontos > 0),
    dificuldade smallint NOT NULL,
    registrado_em timestamp with time zone DEFAULT now() NOT NULL,
    -- Um jogador só pontua uma vez por questão (também evita duplicar em reenvios).
    CONSTRAINT pontuacoes_usuario_questao_unica UNIQUE (usuario_id, questao_numero)
);

-- Acelera o ranking por período (ranking semanal, por exemplo).
CREATE INDEX IF NOT EXISTS pontuacoes_data_idx ON public.pontuacoes (registrado_em);

ALTER TABLE public.pontuacoes ENABLE ROW LEVEL SECURITY;
