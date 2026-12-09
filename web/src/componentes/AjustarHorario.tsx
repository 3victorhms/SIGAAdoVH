import { useEffect, useMemo, useState } from 'react';
import { SIGLA_DIA, type DiaSigaa, type Faixa, type TabelaHorarios, type Turma } from 'compartilhado';
import { faixasDaGrade, removerAjuste, salvarAjuste } from '../ajustes';
import { Icone } from './Icone';

const DIAS: DiaSigaa[] = [2, 3, 4, 5, 6];
const ORDEM = ['M', 'T', 'N'];

/**
 * Grade para o aluno marcar em que horários tem a aula. O horário que o app mostra hoje
 * (do quadro do campus ou do SIGAA) aparece tracejado; o salvo fica só neste aparelho.
 */
export function AjustarHorario({
  turma,
  original,
  horarios,
  grade,
  aoFechar
}: {
  turma: Turma;
  /** Horário sem o ajuste (quadro do campus ou SIGAA). */
  original: Faixa[];
  horarios: TabelaHorarios;
  grade: string[] | null;
  aoFechar: () => void;
}) {
  const codigos = useMemo(() => linhas(grade, [...original, ...turma.faixas]), [grade, original, turma.faixas]);
  const [marcados, setMarcados] = useState(() => new Set(turma.faixas.flatMap((f) => f.codigos.map((c) => `${f.dia}${c}`))));
  const doSistema = new Set(original.flatMap((f) => f.codigos.map((c) => `${f.dia}${c}`)));
  const ajustado = turma.fonteHorario === 'manual';

  useEffect(() => {
    const fechar = (e: KeyboardEvent) => e.key === 'Escape' && aoFechar();
    window.addEventListener('keydown', fechar);
    return () => window.removeEventListener('keydown', fechar);
  }, [aoFechar]);

  const alternar = (chave: string) => {
    const novo = new Set(marcados);
    if (novo.has(chave)) novo.delete(chave);
    else novo.add(chave);
    setMarcados(novo);
  };

  return (
    <>
      <div className="veu" onClick={aoFechar} />
      <div className="dialogo" role="dialog" aria-modal="true" aria-labelledby="titulo-ajuste">
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <h2 id="titulo-ajuste" style={{ margin: 0, fontSize: 20 }}>
              Ajustar horário
            </h2>
            <p className="apagado pequeno" style={{ margin: '2px 0 0' }}>
              {turma.nome}
            </p>
          </div>
          <button type="button" className="botao secundario" onClick={aoFechar} aria-label="Fechar" style={{ padding: '0 12px' }} autoFocus>
            <Icone nome="fechar" tamanho={18} />
          </button>
        </div>
        <p className="pequeno" style={{ color: 'var(--texto-suave)', margin: '12px 0' }}>
          Toque nos horários em que você tem esta aula. <span className="tracejado-legenda">Tracejado</span> = horário oficial (
          {original.some((f) => f.sala) ? 'quadro do campus' : 'SIGAA'}).
        </p>
        <div className="grade-ajuste" style={{ gridTemplateColumns: `52px repeat(${DIAS.length}, minmax(0, 1fr))` }}>
          <span />
          {DIAS.map((d) => (
            <span key={d} className="apagado pequeno" style={{ textAlign: 'center', fontWeight: 600 }}>
              {SIGLA_DIA[d]}
            </span>
          ))}
          {codigos.map((c) => (
            <Linha key={c} codigo={c} hora={horarios[c]?.[0]} marcados={marcados} doSistema={doSistema} alternar={alternar} />
          ))}
        </div>
        <p className="apagado pequeno" style={{ margin: '12px 0 16px' }}>
          Fica salvo só neste aparelho. Se o horário oficial desta turma mudar, o app avisa.
        </p>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          {ajustado && (
            <button
              type="button"
              className="botao secundario"
              onClick={() => {
                removerAjuste(turma);
                aoFechar();
              }}
            >
              Voltar ao oficial
            </button>
          )}
          <button
            type="button"
            className="botao"
            disabled={marcados.size === 0}
            onClick={() => {
              salvarAjuste({ ...turma, faixas: original }, faixasDaGrade(marcados, codigos));
              aoFechar();
            }}
          >
            Salvar
          </button>
        </div>
      </div>
    </>
  );
}

function Linha({
  codigo,
  hora,
  marcados,
  doSistema,
  alternar
}: {
  codigo: string;
  hora: string | undefined;
  marcados: Set<string>;
  doSistema: Set<string>;
  alternar: (chave: string) => void;
}) {
  return (
    <>
      <span className="grade-hora" style={{ fontSize: 11 }}>
        <strong style={{ fontSize: 13 }}>{codigo}</strong>
        {hora?.replace(/^0/, '')}
      </span>
      {DIAS.map((d) => {
        const chave = `${d}${codigo}`;
        const marcado = marcados.has(chave);
        return (
          <button
            key={chave}
            type="button"
            className={`celula-ajuste ${marcado ? 'marcada' : ''} ${doSistema.has(chave) ? 'oficial' : ''}`}
            aria-pressed={marcado}
            aria-label={`${SIGLA_DIA[d]} ${codigo}`}
            onClick={() => alternar(chave)}
          >
            {marcado ? '✓' : ''}
          </button>
        );
      })}
    </>
  );
}

/** Linhas da grade: as do quadro do aluno, ou os turnos que a turma usa. */
function linhas(grade: string[] | null, faixas: Faixa[]): string[] {
  const usados = new Set(faixas.flatMap((f) => f.codigos));
  const base = grade ?? ['M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'T2', 'T3', 'T4', 'T5'];
  const todos = new Set([...base, ...usados]);
  if ([...usados].some((c) => c.startsWith('N'))) for (let n = 1; n <= 5; n++) todos.add(`N${n}`);
  return [...todos].sort((a, b) => ORDEM.indexOf(a[0]!) - ORDEM.indexOf(b[0]!) || Number(a.slice(1)) - Number(b.slice(1)));
}
