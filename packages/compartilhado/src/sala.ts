/** Onde fica uma sala no campus Timóteo: bloco A, bloco B ou o ginásio (quadra). */
export type LugarCampus = 'A' | 'B' | 'quadra';

/**
 * O quadro de horários escreve "B - SALA 11" ou "A - SALA 13"; o servidor deixa como
 * "Sala 11 …" (o bloco B fica implícito, é o das salas de aula) e "Bloco A · Sala 13".
 * Devolve null quando o texto não diz onde é (ex.: um laboratório sem número de sala).
 */
export function lugarDaSala(sala: string | null | undefined): LugarCampus | null {
  if (!sala) return null;
  const bloco = sala.match(/^\s*bloco\s+([a-z])\b/i)?.[1]?.toUpperCase();
  if (bloco === 'A' || bloco === 'B') return bloco;
  if (bloco) return null;
  if (/\bsala\s*\d/i.test(sala)) return 'B';
  if (/\bquadra\b|\bgin[aá]sio\b/i.test(sala)) return 'quadra';
  return null;
}

/** Nome para mostrar: "Bloco B · Sala 11". */
export function nomeDoLugar(lugar: LugarCampus): string {
  return lugar === 'quadra' ? 'Ginásio poliesportivo' : `Bloco ${lugar}`;
}
