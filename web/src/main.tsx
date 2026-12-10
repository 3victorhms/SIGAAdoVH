import { StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router';
import './estilos.css';
import { Layout } from './componentes/Layout';
import { Esqueleto } from './componentes/Partes';
import { useDemora } from './demora';
import { AvisoVersao } from './componentes/AvisoVersao';
import { Boletim } from './paginas/Boletim';
import { Busca } from './paginas/Busca';
import { LugarDoCampus, Mapa } from './paginas/Mapa';
import { Forum, NovoTopico, TopicoDoForum } from './paginas/Forum';
import { Aparencia } from './paginas/Aparencia';
import { Campus } from './paginas/Campus';
import { Noticias } from './paginas/Noticias';
import { Progresso } from './paginas/Progresso';
import { Tarefas } from './paginas/Tarefas';
import { Relatar } from './paginas/Relatar';
import { ContagemDeUso } from './uso';
import { Calendario } from './paginas/Calendario';
import { Entrar } from './paginas/Entrar';
import { Estrutura } from './paginas/Estrutura';
import { Hoje } from './paginas/Hoje';
import { Horario } from './paginas/Horario';
import { Inicio } from './paginas/Inicio';
import { Sobre } from './paginas/Sobre';
import { TurmaPagina } from './paginas/TurmaPagina';
import { ProvedorSessao, useSessao } from './sessao';

function Protegida({ children }: { children: ReactNode }) {
  const { aluno } = useSessao();
  const local = useLocation();
  if (aluno === undefined) return <Abrindo />;
  if (aluno === null) return <Navigate to="/entrar" replace state={{ de: local.pathname + local.search }} />;
  return <>{children}</>;
}

/** Telas do ano letivo (Hoje, Horário, Turma) só fazem sentido com vínculo ativo. */
function SoComVinculoAtivo({ children }: { children: ReactNode }) {
  const { aluno } = useSessao();
  if (aluno && !aluno.vinculoAtivo) return <Navigate to="/" replace />;
  return <>{children}</>;
}

/** Tela de abertura: enquanto confere a sessão. Se demorar, explica sem alarde. */
function Abrindo() {
  const demora = useDemora(true);
  return (
    <main className="pagina" style={{ maxWidth: 480, paddingTop: 80 }}>
      <Esqueleto linhas={3} />
      {demora > 0 && (
        <p className="apagado pequeno" role="status" style={{ textAlign: 'center', marginTop: 16 }}>
          {demora === 1 ? 'Abrindo…' : 'Quase pronto. No primeiro acesso do dia pode levar até um minuto.'}
        </p>
      )}
    </main>
  );
}

/** Sobre e Relatar abrem também sem login; com login, ficam dentro da moldura (menu e abas) como o resto. */
function ComMolduraSeEntrou({ children }: { children: ReactNode }) {
  const { aluno } = useSessao();
  return aluno ? <Layout>{children}</Layout> : <>{children}</>;
}

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <BrowserRouter>
      <ProvedorSessao>
        <Routes>
          <Route path="/entrar" element={<Entrar />} />
          <Route
            path="/sobre"
            element={
              <ComMolduraSeEntrou>
                <Sobre />
              </ComMolduraSeEntrou>
            }
          />
          <Route
            path="/relatar"
            element={
              <ComMolduraSeEntrou>
                <Relatar />
              </ComMolduraSeEntrou>
            }
          />
          <Route
            element={
              <Protegida>
                <Layout />
              </Protegida>
            }
          >
            <Route index element={<Inicio />} />
            <Route
              path="hoje"
              element={
                <SoComVinculoAtivo>
                  <Hoje />
                </SoComVinculoAtivo>
              }
            />
            <Route
              path="horario"
              element={
                <SoComVinculoAtivo>
                  <Horario />
                </SoComVinculoAtivo>
              }
            />
            <Route path="boletim" element={<Boletim />} />
            <Route
              path="turmas/:id"
              element={
                <SoComVinculoAtivo>
                  <TurmaPagina />
                </SoComVinculoAtivo>
              }
            />
            <Route path="estrutura" element={<Estrutura />} />
            <Route path="calendario" element={<Calendario />} />
            <Route path="busca" element={<Busca />} />
            <Route path="aparencia" element={<Aparencia />} />
            <Route path="campus" element={<Campus />} />
            <Route path="noticias" element={<Noticias />} />
            <Route path="progresso" element={<Progresso />} />
            <Route path="tarefas" element={<Tarefas />} />
            <Route path="forum" element={<Forum />} />
            <Route path="forum/novo" element={<NovoTopico />} />
            <Route path="forum/:id" element={<TopicoDoForum />} />
            <Route path="mapa" element={<Mapa />} />
            <Route path="mapa/:lugar" element={<LugarDoCampus />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
        <AvisoVersao />
        <ContagemDeUso />
      </ProvedorSessao>
    </BrowserRouter>
  </StrictMode>
);
