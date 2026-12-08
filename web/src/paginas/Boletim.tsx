import { Fragment, useState } from 'react';
import { Link } from 'react-router';
import { formatarNota, separarNotas, simular, type RespostaInicio, type RespostaNotas, type Turma } from 'compartilhado';
import { useDados } from '../dados';
import { Icone } from '../componentes/Icone';
import { ErroCarregar, Esqueleto, EtiquetaArea, Migalhas } from '../componentes/Partes';
import { Simulacao } from '../componentes/Simulacao';

export function Boletim() {
  const inicio = useDados<RespostaInicio>('/inicio');
  const notas = useDados<RespostaNotas>('/notas');
  const [aberta, setAberta] = useState<string | null>(null);

  const turmas = inicio.dados?.turmas ?? [];
  const porId = new Map((notas.dados?.turmas ?? []).map((t) => [t.turmaId, t]));
  const porNome = (a: Turma, b: Turma) => a.nome.localeCompare(b.nome, 'pt-BR');
  const grupos: [string, Turma[], string][] = [
    ['Formação geral', turmas.filter((t) => t.area === 'geral').sort(porNome), 'var(--laranja-texto)'],
    ['Formação técnica', turmas.filter((t) => t.area === 'tecnica').sort(porNome), 'var(--azul-claro)']
  ];
  const erro = inicio.erro ?? notas.erro;

  return (
    <main className="pagina">
      <Migalhas
        itens={[
          ['Início', '/'],
          ['Boletim', null]
        ]}
      />
      <div className="pagina-cabecalho">
        <div>
          <h1 className="titulo">Boletim {notas.dados?.periodo ?? ''}</h1>
          <p className="subtitulo nao-imprimir">Toque numa disciplina para ver quanto falta para passar.</p>
        </div>
        <button type="button" className="botao secundario nao-imprimir" onClick={notas.recarregar} disabled={notas.carregando}>
          <Icone nome="atualizar" tamanho={18} />
          {notas.carregando ? 'Atualizando…' : 'Atualizar'}
        </button>
      </div>

      {erro && !notas.dados && <ErroCarregar erro={erro} tentarDeNovo={notas.recarregar} />}
      {!notas.dados || !inicio.dados ? (
        <div className="cartao">
          <p className="apagado pequeno" style={{ marginBottom: 12 }}>
            Buscando as notas de cada disciplina no SIGAA. Pode levar alguns segundos.
          </p>
          <Esqueleto linhas={6} altura={28} />
        </div>
      ) : (
        <section className="cartao compacto">
          <table className="tabela">
            <thead>
              <tr>
                <th scope="col">Disciplina</th>
                <th scope="col" className="so-largo">
                  1º
                </th>
                <th scope="col" className="so-largo">
                  2º
                </th>
                <th scope="col" className="so-largo">
                  3º
                </th>
                <th scope="col" className="so-largo">
                  4º
                </th>
                <th scope="col">Total</th>
                <th scope="col" className="so-largo">
                  Faltas
                </th>
                <th scope="col">
                  <span className="so-leitor">Situação</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {grupos.map(([titulo, lista, cor]) =>
                lista.length === 0 ? null : (
                  <Fragment key={titulo}>
                    <tr>
                      <th scope="rowgroup" colSpan={8} className="linha-grupo" style={{ color: cor }}>
                        <span className="ponto" style={{ background: cor, marginRight: 8 }} />
                        {titulo}
                      </th>
                    </tr>
                    {lista.map((t) => {
                      const item = porId.get(t.id);
                      const notasDaTurma = item?.notas.ok ? item.notas.dados : null;
                      const valores = notasDaTurma ? separarNotas(notasDaTurma).bimestres.map((b) => b?.valor ?? null) : [null, null, null, null];
                      const s = simular(valores);
                      const temNota = valores.some((v) => v !== null);
                      return (
                        <LinhaTurma
                          key={t.id}
                          turma={t}
                          aberta={aberta === t.id}
                          alternar={() => setAberta(aberta === t.id ? null : t.id)}
                          valores={valores}
                          total={temNota ? s.garantidos : null}
                          faltas={item?.faltas.ok ? item.faltas.dados : null}
                          erro={item && !item.notas.ok ? item.notas.erro : null}
                          situacao={!temNota ? null : s.situacao}
                          grupos={notasDaTurma}
                        />
                      );
                    })}
                  </Fragment>
                )
              )}
            </tbody>
          </table>
        </section>
      )}
      <p className="apagado pequeno">Anos anteriores e o PDF do boletim ainda ficam no SIGAA original.</p>
    </main>
  );
}

function LinhaTurma(p: {
  turma: Turma;
  aberta: boolean;
  alternar: () => void;
  valores: (number | null)[];
  total: number | null;
  faltas: number | null;
  erro: string | null;
  situacao: ReturnType<typeof simular>['situacao'] | null;
  grupos: import('compartilhado').GrupoNotas[] | null;
}) {
  const etiqueta =
    p.situacao === 'aprovado'
      ? ['verde', 'Passou']
      : p.situacao === 'possivel'
        ? ['', 'Em aberto']
        : p.situacao === 'impossivel' || p.situacao === 'reprovado'
          ? ['vermelho', 'Atenção']
          : null;
  return (
    <>
      <tr className="clicavel" onClick={p.alternar}>
        <td>
          <button
            type="button"
            aria-expanded={p.aberta}
            onClick={(e) => {
              e.stopPropagation();
              p.alternar();
            }}
            style={{ background: 'none', border: 0, padding: 0, textAlign: 'left', cursor: 'pointer', color: 'inherit' }}
          >
            <span style={{ display: 'block', fontWeight: 600 }}>{p.turma.nome}</span>
            <span className="apagado pequeno">{p.turma.codigo}</span>
          </button>
        </td>
        {p.valores.map((v, i) => (
          <td key={i} className="so-largo">
            {formatarNota(v)}
          </td>
        ))}
        <td style={{ fontWeight: 700 }}>{p.erro ? '—' : formatarNota(p.total)}</td>
        <td className="so-largo">{p.faltas ?? '—'}</td>
        <td>{etiqueta && <span className={`etiqueta ${etiqueta[0]}`}>{etiqueta[1]}</span>}</td>
      </tr>
      {p.aberta && (
        <tr>
          <td colSpan={8} style={{ textAlign: 'left', padding: 14, background: 'var(--fundo)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
              <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <EtiquetaArea area={p.turma.area} />
                <span className="apagado pequeno so-celular">Faltas: {p.faltas ?? '—'}</span>
              </span>
              <Link to={`/turmas/${p.turma.id}`}>Abrir turma</Link>
            </div>
            {p.erro ? <p className="aviso">{p.erro}</p> : p.grupos && <Simulacao grupos={p.grupos} detalhes />}
          </td>
        </tr>
      )}
    </>
  );
}
