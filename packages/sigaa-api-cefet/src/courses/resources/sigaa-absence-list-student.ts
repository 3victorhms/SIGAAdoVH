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
}
