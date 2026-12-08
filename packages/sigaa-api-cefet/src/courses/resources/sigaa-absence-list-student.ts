/**
 * @category Public
 */
export interface AbsenceDay {
  date: Date;
  numOfAbsences: number;
}

/**
 * @category Public
 */
export interface AbsenceList {
  list: AbsenceDay[];
  totalAbsences: number;
  /** null when the institution does not show it (e.g. CEFET-MG) */
  maxAbsences: number | null;
  /** Aulas com frequência "Não Registrada" (CEFET-MG). */
  notRegistered?: Date[];
  /** Linhas "Rótulo: valor" mostradas abaixo do quadro (estatísticas). */
  statistics?: { label: string; value: string }[];
}
