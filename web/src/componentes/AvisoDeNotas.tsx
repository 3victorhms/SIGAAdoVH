import { useEffect } from 'react';
import type { RespostaInicio, RespostaNotas } from 'compartilhado';
import { avisarNotasNovas } from '../avisos';
import { useDados } from '../dados';
import { calcularNovidades, lerFoto } from '../novidades';

/**
 * Sem nada na tela: quando o app abre (ou as notas atualizam), compara as notas com as que a pessoa já
 * viu em Hoje e avisa no aparelho as novas. Usa os mesmos dados que o Início já busca.
 */
export function AvisoDeNotas({ desligado = false }: { desligado?: boolean }) {
  const inicio = useDados<RespostaInicio>(desligado ? null : '/inicio');
  const notas = useDados<RespostaNotas>(desligado || !inicio.dados ? null : '/notas');
  const matricula = inicio.dados?.aluno.matricula;

  useEffect(() => {
    if (desligado || !matricula || !inicio.dados || !notas.dados) return;
    const novidades = calcularNovidades(lerFoto(matricula), notas.dados, undefined, inicio.dados.turmas);
    void avisarNotasNovas(novidades);
  }, [desligado, matricula, inicio.dados, notas.dados]);

  return null;
}
