import { useState } from 'react';
import type { EstruturaCurricular, RespostaInicio } from 'compartilhado';
import { useDados } from '../dados';
import { ErroCarregar, Esqueleto, Migalhas } from '../componentes/Partes';

export function Estrutura() {
  const { dados, erro, recarregar } = useDados<EstruturaCurricular>('/estrutura');
  const inicio = useDados<RespostaInicio>('/inicio');
  const cursando = new Set((inicio.dados?.turmas ?? []).map((t) => t.codigo));
  const [ano, setAno] = useState<number | null>(null);

  const anos = dados?.anos ?? [];
  const anoAtual = anos.find((a) => a.disciplinas.some((d) => cursando.has(d.codigo)))?.ano;
  const escolhido = anos.find((a) => a.ano === (ano ?? anoAtual ?? anos[0]?.ano));
  const total = (escolhido?.disciplinas ?? []).reduce((s, d) => s + (d.cargaHoraria ?? 0), 0);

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
            {dados.curso} · código {dados.codigo}
            {dados.turno ? ` · ${dados.turno}` : ''}
          </p>
        )}
      </div>

      {erro && !dados ? (
        <ErroCarregar erro={erro} tentarDeNovo={recarregar} />
      ) : !dados || !escolhido ? (
        <Esqueleto linhas={6} altura={28} />
      ) : (
        <>
          <div className="dias" role="group" aria-label="Ano">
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
                    <td className="numeros">{d.cargaHoraria !== null ? `${d.cargaHoraria} h` : '—'}</td>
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
