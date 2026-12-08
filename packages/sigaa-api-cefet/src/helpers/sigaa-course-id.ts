/**
 * Finds the course (turma) id in the POST values of the "access course" button.
 * Most SIGAA instances use "idTurma"; others (e.g. CEFET-MG) may use another name,
 * so any key that looks like a course id is accepted.
 * @category Internal
 */
export function getCourseIdFromPostValues(
  postValues: Record<string, string>
): string | undefined {
  if (postValues['idTurma']) return postValues['idTurma'];
  const keys = Object.keys(postValues);
  const preferred = [
    /^id_?turma$/i,
    /^turma_?id$/i,
    /^frontEndIdTurma$/i,
    /idturma/i,
    /turma.*id|id.*turma/i
  ];
  for (const pattern of preferred) {
    const key = keys.find((k) => pattern.test(k) && postValues[k]);
    if (key) return postValues[key];
  }
  return undefined;
}
