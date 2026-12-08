import { useState } from 'react';
import { MEDIA_APROVACAO, VALOR_BIMESTRES, formatarNota, separarNotas, simular, type GrupoNotas } from 'compartilhado';

/**
 * Notas da turma como o SIGAA organiza (bimestres com as avaliações de cada um, R1 e R2)
 * e o "quanto falta para passar", com simulação das notas que ainda não saíram.
 * Considera bimestres de 20/30/20/30 e média 60.
 */
export function Simulacao({ grupos, colunas = 4, detalhes = false }: { grupos: GrupoNotas[]; colunas?: 2 | 4; detalhes?: boolean }) {
  const { bimestres, recuperacoes } = separarNotas(grupos);
  const reais = VALOR_BIMESTRES.map((_, i) => bimestres[i]?.valor ?? null);
  const [simuladas, setSimuladas] = useState<(string | null)[]>(VALOR_BIMESTRES.map(() => null));
  const notas = reais.map((r, i) => {
    if (r !== null) return r;
    const s = simuladas[i];
    if (!s) return null;
    const n = Number(s.replace(',', '.'));
    return Number.isFinite(n) ? n : null;
  });
  const real = simular(reais);
  const com = simular(notas);
  const simulando = simuladas.some((s) => s);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="grade-bimestres" style={{ display: 'grid', gridTemplateColumns: `repeat(${colunas}, minmax(0, 1fr))`, gap: 8 }}>
        {VALOR_BIMESTRES.map((valor, i) => {
          const avaliacoes = (bimestres[i]?.notas ?? []).filter((n) => n.nome && n.nome.toLowerCase() !== 'nota');
          return (
            <div key={i} className="bimestre">
              <div className="apagado pequeno">
                {i + 1}º bimestre
                <br />
                até {valor}
              </div>
              {reais[i] !== null ? (
                <div className="numeros" style={{ fontSize: 22, fontWeight: 700, marginTop: 4 }}>
                  {formatarNota(reais[i])}
                </div>
              ) : (
                <input
                  className="campo-nota numeros"
                  inputMode="decimal"
                  aria-label={`Simular nota do ${i + 1}º bimestre (até ${valor})`}
                  placeholder="?"
                  value={simuladas[i] ?? ''}
                  onChange={(e) => setSimuladas((a) => a.map((x, j) => (j === i ? e.target.value.replace(/[^\d.,]/g, '').slice(0, 5) || null : x)))}
                  style={{ marginTop: 4 }}
                />
              )}
              {detalhes && avaliacoes.length > 0 && (
                <ul className="avaliacoes">
                  {avaliacoes.map((a) => (
                    <li key={a.nome}>
                      <span>{a.nome}</span>
                      <strong className="numeros">{formatarNota(a.valor)}</strong>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>

      {recuperacoes.length > 0 && (
        <div className="recuperacoes">
          <span className="apagado pequeno">Recuperações</span>
          {recuperacoes.map((r) => (
            <span key={r.nome}>
              <span className="apagado">{r.nome}</span> <strong className="numeros">{formatarNota(r.valor)}</strong>
            </span>
          ))}
        </div>
      )}

      <Resultado titulo="Com as notas que já saíram" s={real} />
      {simulando && <Resultado titulo="Com a sua simulação" s={com} />}
      <p className="apagado pequeno">
        Total do ano: 100 pontos. Para passar direto: {MEDIA_APROVACAO}. Os campos com “?” são bimestres sem nota: digite um valor para simular.
      </p>
    </div>
  );
}

function Resultado({ titulo, s }: { titulo: string; s: ReturnType<typeof simular> }) {
  const texto =
    s.situacao === 'aprovado'
      ? `Já tem ${formatarNota(s.garantidos)} pontos: passou da média.`
      : s.situacao === 'reprovado'
        ? `Terminou com ${formatarNota(s.garantidos)} pontos, abaixo de ${MEDIA_APROVACAO}.`
        : s.situacao === 'impossivel'
          ? `Faltam ${formatarNota(s.falta)} pontos, mas só restam ${s.emAberto} em aberto: não dá para passar direto.`
          : `Faltam ${formatarNota(s.falta)} pontos dos ${s.emAberto} em aberto (${Math.ceil((s.aproveitamentoNecessario ?? 0) * 100)}% do que falta).`;
  const cor = s.situacao === 'aprovado' ? 'var(--verde)' : s.situacao === 'possivel' ? 'var(--azul-claro)' : 'var(--vermelho-texto)';
  return (
    <div style={{ padding: '12px 14px', borderRadius: 14, border: `1px solid var(--borda)` }}>
      <div className="apagado pequeno">{titulo}</div>
      <div style={{ marginTop: 2, fontWeight: 600, color: cor }}>{texto}</div>
    </div>
  );
}
