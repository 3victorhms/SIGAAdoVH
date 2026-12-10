import { useState } from 'react';
import { Link } from 'react-router';
import type { RespostaEstrutura, RespostaInicio, RespostaNotas, Turma } from 'compartilhado';
import { carregar, lerDoCache, useDados, useVersaoDoCache } from '../dados';
import { ErroCarregar, Esqueleto, Migalhas, Voltar } from '../componentes/Partes';
import { calcularProgresso, type AnoDoCurso, type Estado } from '../progresso';

const caminhoDoAno = (periodo: string) => `/notas?ano=${encodeURIComponent(periodo)}`;

const ESTADOS: Record<Estado, { texto: string; cor: string }> = {
  aprovada: { texto: 'aprovado', cor: 'var(--verde)' },
  cursada: { texto: 'cursada', cor: 'var(--azul-claro)' },
  cursando: { texto: 'cursando', cor: 'var(--azul)' },
  reprovada: { texto: 'reprovado', cor: 'var(--vermelho)' },
  falta: { texto: 'a cursar', cor: 'var(--texto-apagado)' }
};

const COR_DO_SELO: Record<AnoDoCurso['selo'], string> = {
  Concluído: 'verde',
  Cursado: 'azul',
  'Em curso': 'azul',
  'Com pendência': 'laranja',
  'A cursar': ''
};

/** Quanto do curso já foi feito: a estrutura curricular cruzada com as turmas de todos os anos. */
export function Progresso() {
  const estrutura = useDados<RespostaEstrutura>('/estrutura');
  const todas = useDados<Turma[]>('/turmas-de-todos-os-anos');
  const inicio = useDados<RespostaInicio>('/inicio');
  useVersaoDoCache();
  const [aberto, setAberto] = useState<number | null>(null);
  const [conferindo, setConferindo] = useState<{ feitos: number; total: number } | null>(null);

  const periodoAtual = inicio.dados?.turmas[0]?.periodo ?? '';
  const anteriores = [...new Set((todas.dados ?? []).map((t) => t.periodo))].filter((p) => p && p !== periodoAtual).sort();

  // Situações finais dos anos já abertos (aqui ou no Boletim).
  const situacoes: Record<string, string | null> = {};
  for (const p of anteriores) for (const t of lerDoCache<RespostaNotas>(caminhoDoAno(p))?.turmas ?? []) situacoes[t.turmaId] = t.situacao;
  const faltamAnos = anteriores.filter((p) => !lerDoCache<RespostaNotas>(caminhoDoAno(p)));

  async function conferir() {
    setConferindo({ feitos: 0, total: faltamAnos.length });
    // Um ano por vez: cada um abre o boletim de todas as turmas daquele ano no SIGAA.
    for (const [n, p] of faltamAnos.entries()) {
      await carregar(caminhoDoAno(p));
      setConferindo({ feitos: n + 1, total: faltamAnos.length });
    }
    setConferindo(null);
  }

  const erro = estrutura.erro ?? todas.erro;
  const pronto = estrutura.dados && todas.dados && inicio.dados;
  const progresso = pronto ? calcularProgresso(estrutura.dados!.estrutura, todas.dados!, periodoAtual, situacoes) : null;
  const anoEmCurso = progresso?.anos.find((a) => a.selo === 'Em curso')?.ano ?? null;
  const abertoAgora = aberto ?? anoEmCurso;

  return (
    <main className="pagina" style={{ maxWidth: 760 }}>
      <Migalhas
        itens={[
          ['Início', '/'],
          ['Progresso no curso', null]
        ]}
      />
      <Voltar />
      <div className="pagina-cabecalho">
        <div>
          <h1 className="titulo">Progresso no curso</h1>
          {estrutura.dados && (
            <p className="subtitulo">
              {estrutura.dados.estrutura.curso} · estrutura {estrutura.dados.estrutura.codigo}
            </p>
          )}
        </div>
      </div>

      {erro && !pronto && <ErroCarregar erro={erro} tentarDeNovo={estrutura.erro ? estrutura.recarregar : todas.recarregar} />}
      {!pronto && !erro && <Esqueleto linhas={4} forma="cartoes" />}

      {progresso && (
        <>
          <section className="cartao progresso-resumo" aria-label="Resumo">
            <Anel feitas={progresso.feitas} cursando={progresso.cursando} total={progresso.total} />
            <div>
              <p className="progresso-numero">
                {progresso.feitas} de {progresso.total} matérias
              </p>
              <p className="item-sub">
                {[
                  progresso.cursando ? `${progresso.cursando} em curso agora` : null,
                  progresso.reprovadas ? `${progresso.reprovadas} com reprovação` : null,
                  progresso.total - progresso.feitas - progresso.cursando - progresso.reprovadas > 0
                    ? `${progresso.total - progresso.feitas - progresso.cursando - progresso.reprovadas} a cursar`
                    : null
                ]
                  .filter(Boolean)
                  .join(' · ') || 'Todas cursadas'}
              </p>
            </div>
          </section>

          {progresso.semConferir > 0 && (
            <section className="cartao compacto" style={{ marginTop: 12 }}>
              <p style={{ margin: 0 }}>
                {progresso.semConferir === 1 ? '1 matéria de ano anterior' : `${progresso.semConferir} matérias de anos anteriores`} ainda sem a situação final
                conferida.
              </p>
              {faltamAnos.length > 0 && (
                <button type="button" className="botao secundario" style={{ marginTop: 10 }} onClick={() => void conferir()} disabled={!!conferindo}>
                  {conferindo ? `Lendo o boletim… ${conferindo.feitos} de ${conferindo.total} anos` : 'Conferir aprovação no boletim'}
                </button>
              )}
            </section>
          )}

          <div className="anos-progresso">
            {progresso.anos.map((a) => {
              const estaAberto = abertoAgora === a.ano;
              const resumo = resumoDoAno(a);
              return (
                <section key={a.ano} className="cartao ano-progresso">
                  <button type="button" className="ano-progresso-topo" aria-expanded={estaAberto} onClick={() => setAberto(estaAberto ? -1 : a.ano)}>
                    <span className="item-corpo">
                      <span className="item-titulo" style={{ display: 'block', fontSize: 16 }}>
                        {a.ano}º ano
                      </span>
                      <span className="item-sub" style={{ display: 'block' }}>
                        {resumo}
                      </span>
                    </span>
                    <span className={'etiqueta ' + COR_DO_SELO[a.selo]}>{a.selo}</span>
                  </button>
                  {estaAberto && (
                    <ul className="lista materias-progresso">
                      {a.materias.map((m) => (
                        <li key={m.codigo}>
                          <span className="ponto" style={{ background: ESTADOS[m.estado].cor }} aria-hidden="true" />
                          <span className="item-corpo">
                            {m.turmaId && m.estado === 'cursando' ? <Link to={`/turmas/${m.turmaId}`}>{m.nome}</Link> : m.nome}
                          </span>
                          <span className="item-sub" style={{ marginTop: 0, textAlign: 'right' }}>
                            {m.situacao ?? ESTADOS[m.estado].texto}
                            {m.periodo && m.estado !== 'cursando' ? ` · ${m.periodo}` : ''}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>

          <p className="item-sub" style={{ marginTop: 12 }}>
            Da <Link to="/estrutura">estrutura curricular</Link> do SIGAA com as turmas de cada ano. “Cursada” quer dizer que houve turma num ano anterior;
            aprovado ou reprovado vem da situação final do boletim.
          </p>
        </>
      )}
    </main>
  );
}

function resumoDoAno(a: AnoDoCurso): string {
  const n = a.materias.length;
  const conta = (e: Estado) => a.materias.filter((m) => m.estado === e).length;
  switch (a.selo) {
    case 'Concluído':
      return `Aprovado em todas as ${n}`;
    case 'Em curso':
      return `${n} matérias · ${conta('cursando')} cursando agora`;
    case 'A cursar':
      return `${n} matérias`;
    case 'Cursado':
      return `${n} matérias, todas cursadas`;
    case 'Com pendência': {
      const partes = [conta('reprovada') ? `${conta('reprovada')} com reprovação` : null, conta('falta') ? `${conta('falta')} sem turma` : null];
      return `${n} matérias · ${partes.filter(Boolean).join(' · ')}`;
    }
  }
}

function Anel({ feitas, cursando, total }: { feitas: number; cursando: number; total: number }) {
  const r = 38;
  const volta = 2 * Math.PI * r;
  const parte = (x: number) => (total ? (x / total) * volta : 0);
  const pct = total ? Math.round((feitas / total) * 100) : 0;
  return (
    <svg
      width="92"
      height="92"
      viewBox="0 0 92 92"
      role="img"
      aria-label={`${feitas} de ${total} matérias cursadas, ${cursando} em curso`}
      style={{ flex: 'none' }}
    >
      <circle cx="46" cy="46" r={r} fill="none" stroke="var(--borda)" strokeWidth="10" />
      <circle
        cx="46"
        cy="46"
        r={r}
        fill="none"
        stroke="var(--azul-borda)"
        strokeWidth="10"
        strokeDasharray={`${parte(feitas + cursando)} ${volta}`}
        transform="rotate(-90 46 46)"
      />
      <circle
        cx="46"
        cy="46"
        r={r}
        fill="none"
        stroke="var(--azul)"
        strokeWidth="10"
        strokeDasharray={`${parte(feitas)} ${volta}`}
        transform="rotate(-90 46 46)"
      />
      <text x="46" y="52" textAnchor="middle" fill="var(--texto)" fontSize="18" fontWeight="700">
        {pct}%
      </text>
    </svg>
  );
}
