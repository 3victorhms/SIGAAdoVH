# Testes do fork para o SIGAA do CEFET-MG

Testes com HTML de exemplo (sem acessar o SIGAA de verdade) para as adaptações feitas no CEFET-MG:
status do vínculo, tabela de turmas com `<th>`, turma (número) e carga horária, botões com
`prevenirDuploClique`, ID da turma sem `idTurma`, aulas e participantes.

```bash
npm run build      # gera dist/
npm run test:cefet # roda todos os testes desta pasta
```
