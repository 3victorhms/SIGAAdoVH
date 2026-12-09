import { StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router';
import './estilos.css';
import { Layout } from './componentes/Layout';
import { Esqueleto } from './componentes/Partes';
import { Boletim } from './paginas/Boletim';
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
  if (aluno === undefined) {
    return (
      <main className="pagina" style={{ maxWidth: 480, paddingTop: 80 }}>
        <Esqueleto linhas={3} />
      </main>
    );
  }
  if (aluno === null) return <Navigate to="/entrar" replace state={{ de: local.pathname }} />;
  return <>{children}</>;
}

/** Telas do ano letivo (Hoje, Horário, Turma) só fazem sentido com vínculo ativo. */
function SoComVinculoAtivo({ children }: { children: ReactNode }) {
  const { aluno } = useSessao();
  if (aluno && !aluno.vinculoAtivo) return <Navigate to="/" replace />;
  return <>{children}</>;
}

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <BrowserRouter>
      <ProvedorSessao>
        <Routes>
          <Route path="/entrar" element={<Entrar />} />
          <Route path="/sobre" element={<Sobre />} />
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
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </ProvedorSessao>
    </BrowserRouter>
  </StrictMode>
);
