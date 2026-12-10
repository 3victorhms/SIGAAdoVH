import { Link } from 'react-router';
import { resumirFaltas, type RespostaNotas } from 'compartilhado';
import { useDados } from '../dados';
import { Icone } from './Icone';
import { useAulasDoAnoAcabaram } from '../anoLetivo';

/**
 * Aviso de faltas antes de chegar ao limite de 25% do ano (reprovação por falta).
 * Aparece a partir de metade do limite; fica vermelho a partir de 80%. Some quando os bimestres acabam.
 */
export function AlertaFaltas() {
  const { dados } = useDados<RespostaNotas>('/notas');
  // Sem aulas pela frente (bimestres encerrados), o aviso não ajuda em nada. Enquanto o calendário
  // carrega, não dá para saber: melhor não mostrar do que avisar e o aviso sumir em seguida.
  const acabou = useAulasDoAnoAcabaram();
  if (!dados || dados.periodo !== dados.periodoAtual || acabou !== false) return null;
  const r = resumirFaltas(
    dados.turmasDoAno.map((t) => {
      const item = dados.turmas.find((x) => x.turmaId === t.id);
      return item?.faltas.ok ? item.faltas.dados : 0;
    }),
    dados.turmasDoAno.map((t) => t.cargaHoraria),
    dados.cargaHorariaEm,
    dados.faltasOficiais ?? null
  );
  if (r.limite === null || r.restantes === null || r.limite === 0) return null;
  const uso = r.total / r.limite;
  if (uso < 0.5) return null;
  const grave = uso >= 0.8;
  return (
    <Link to="/boletim" className={`alerta-faltas ${grave ? 'grave' : ''}`} role="status">
      <Icone nome="aviso" />
      <span style={{ flex: 1 }}>
        {r.restantes === 0 ? (
          <>
            <strong>Você passou do limite de faltas.</strong> São {r.total} faltas para um limite de cerca de {r.limite} (25% das aulas). Confira no SIGAA e
            procure a coordenação.
          </>
        ) : (
          <>
            <strong>{r.restantes === 1 ? 'Falta cerca de 1 falta' : `Faltam cerca de ${r.restantes} faltas`} para o limite de 25%.</strong> Você tem {r.total}{' '}
            de {r.limite} permitidas no ano{r.oficial ? ', pela conta do SIGAA' : ''}.
          </>
        )}
      </span>
      <Icone nome="direita" />
    </Link>
  );
}
