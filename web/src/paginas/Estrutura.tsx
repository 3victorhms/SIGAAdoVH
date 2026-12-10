import { useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { RespostaEstrutura, RespostaInicio, VersaoEstrutura } from 'compartilhado';
import { useDados } from '../dados';
import { ErroCarregar, Esqueleto, Migalhas } from '../componentes/Partes';

/**
 * Estrutura curricular: abre na do aluno; dá para ver as outras versões do curso (antigas e
 * próximas) e as de outros cursos. A escolha fica no endereço (?curso=&codigo=).
 */
export function Estrutura() {
  const [params, setParams] = useSearchParams();
  const curso = params.get('curso') ?? '';
  const codigo = params.get('codigo') ?? '';
  const busca = new URLSearchParams({ ...(curso && { curso }), ...(codigo && { codigo }) }).toString();
  const { dados, erro, recarregar } = useDados<RespostaEstrutura>(`/estrutura${busca ? `?${busca}` : ''}`);
  const inicio = useDados<RespostaInicio>('/inicio');
  // Enquanto a outra versão carrega, os seletores continuam no lugar (com os dados da anterior).
  const ultima = useRef<RespostaEstrutura | null>(null);
  if (dados) ultima.current = dados;
  const opcoes = dados ?? ultima.current;
  const [ano, setAno] = useState<number | null>(null);

  const ehDoAluno = !!dados && dados.estrutura.codigo === dados.codigoDoAluno && (!dados.curso || dados.curso === dados.cursoDoAluno);
  const cursando = new Set(ehDoAluno ? (inicio.dados?.turmas ?? []).map((t) => t.codigo) : []);
  const anos = dados?.estrutura.anos ?? [];
  const anoAtual = anos.find((a) => a.disciplinas.some((d) => cursando.has(d.codigo)))?.ano;
  const escolhido = anos.find((a) => a.ano === ano) ?? anos.find((a) => a.ano === anoAtual) ?? anos[0];
  const total = (escolhido?.disciplinas ?? []).reduce((s, d) => s + (d.cargaHoraria ?? 0), 0);

  function escolher(novo: { curso?: string; codigo?: string }) {
    const p = new URLSearchParams();
    const c = novo.curso ?? curso;
    if (c && c !== opcoes?.cursoDoAluno) p.set('curso', c);
    if (novo.codigo) p.set('codigo', novo.codigo);
    setAno(null);
    setParams(p, { replace: true });
  }

  return (
    <main className="pagina">
      <Migalhas
        itens={[
          ['Início', '/'],
          ['Estrutura curricular', null]
        ]}
      />
      <div>
        <h1 className="titulo">Estrutura curricular</h1>
        {dados && (
          <p className="subtitulo">
            {dados.estrutura.curso} · código {dados.estrutura.codigo}
            {dados.estrutura.turno ? ` · ${dados.estrutura.turno}` : ''}
          </p>
        )}
        {ehDoAluno && (
          <Link to="/progresso" style={{ display: 'inline-block', marginTop: 6 }}>
            Ver quanto do curso você já fez
          </Link>
        )}
      </div>

      {opcoes && (opcoes.cursos.length > 1 || opcoes.versoes.length > 1) && (
        <section className="cartao compacto filtros-estrutura" aria-label="Escolher estrutura">
          {opcoes.cursos.length > 1 && (
            <label className="campo-estrutura">
              <span className="rotulo-campo">Curso</span>
              <select className="seletor" value={curso || opcoes.cursoDoAluno || opcoes.curso || ''} onChange={(e) => escolher({ curso: e.target.value })}>
                {ordenarCursos(opcoes).map((c) => (
                  <option key={c.valor} value={c.valor}>
                    {c.nome}
                    {c.valor === opcoes.cursoDoAluno ? ' (seu curso)' : ''}
                  </option>
                ))}
              </select>
            </label>
          )}
          {opcoes.versoes.length > 1 && (
            <div>
              <span className="rotulo-campo">Versão</span>
              <div className="dias anos-boletim" role="group" aria-label="Versão da estrutura">
                {ordenarVersoes(opcoes.versoes).map((v) => (
                  <button
                    key={v.codigo}
                    type="button"
                    className="chip"
                    aria-pressed={v.codigo === (codigo || (dados ?? opcoes).estrutura.codigo)}
                    onClick={() => escolher({ codigo: v.codigo })}
                    title={`Código ${v.codigo}${v.ativa ? '' : ' · inativa no SIGAA'}`}
                  >
                    {rotuloVersao(v, opcoes.versoes)}
                    {v.codigo === opcoes.codigoDoAluno && (!opcoes.curso || opcoes.curso === opcoes.cursoDoAluno) ? ' · sua' : ''}
                  </button>
                ))}
              </div>
            </div>
          )}
          {dados && !ehDoAluno && (
            <p className="pequeno apagado" style={{ margin: 0 }}>
              Esta não é a sua estrutura. <Link to="/estrutura">Voltar para a sua</Link>
            </p>
          )}
        </section>
      )}

      {erro && !dados ? (
        <ErroCarregar erro={erro} tentarDeNovo={recarregar} />
      ) : !dados || !escolhido ? (
        <Esqueleto forma="tabela" linhas={10} />
      ) : (
        <>
          <div className="dias anos-boletim" role="group" aria-label="Ano">
            {anos.map((a) => (
              <button key={a.ano} type="button" className="chip" aria-pressed={a.ano === escolhido.ano} onClick={() => setAno(a.ano)}>
                {a.ano}º ano{a.ano === anoAtual ? ' · atual' : ''}
              </button>
            ))}
          </div>
          <section className="cartao compacto">
            <table className="tabela">
              <thead>
                <tr>
                  <th scope="col">Disciplina</th>
                  <th scope="col" className="so-largo">
                    Código
                  </th>
                  <th scope="col">Carga</th>
                </tr>
              </thead>
              <tbody>
                {escolhido.disciplinas.map((d) => (
                  <tr key={d.codigo}>
                    <td>
                      <span style={{ fontWeight: 600 }}>{d.nome}</span>
                      {cursando.has(d.codigo) && (
                        <span className="etiqueta azul" style={{ marginLeft: 8 }}>
                          Cursando
                        </span>
                      )}
                      <span className="apagado pequeno so-celular" style={{ display: 'block' }}>
                        {d.codigo}
                      </span>
                    </td>
                    <td className="so-largo apagado">{d.codigo}</td>
                    <td className="numeros" style={{ whiteSpace: 'nowrap' }}>
                      {d.cargaHoraria !== null ? `${d.cargaHoraria} h` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td style={{ fontWeight: 700 }}>Total do {escolhido.ano}º ano</td>
                  <td className="so-largo" />
                  <td className="numeros" style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                    {total} h
                  </td>
                </tr>
              </tfoot>
            </table>
          </section>
          <p className="apagado pequeno">Carga horária como o SIGAA mostra. O limite de faltas (25%) é calculado pelo SIGAA sobre as aulas dadas no ano.</p>
        </>
      )}
    </main>
  );
}

/** O curso do aluno primeiro; os outros em ordem alfabética. */
function ordenarCursos(r: RespostaEstrutura) {
  return [...r.cursos].sort((a, b) => (a.valor === r.cursoDoAluno ? -1 : b.valor === r.cursoDoAluno ? 1 : a.nome.localeCompare(b.nome, 'pt-BR')));
}

/** Da mais antiga para a mais nova. */
function ordenarVersoes(v: VersaoEstrutura[]) {
  return [...v].sort((a, b) => (a.ano ?? 0) - (b.ano ?? 0) || a.codigo.localeCompare(b.codigo));
}

/** "Desde 2024"; se duas versões têm o mesmo ano (ou não têm ano), o código diferencia. */
function rotuloVersao(v: VersaoEstrutura, todas: VersaoEstrutura[]): string {
  if (v.ano === null) return v.codigo;
  const repetido = todas.filter((o) => o.ano === v.ano).length > 1;
  return repetido ? `Desde ${v.ano} (${v.codigo})` : `Desde ${v.ano}`;
}
