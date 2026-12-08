// Roda os testes do fork em sequência (funciona no Windows, Linux e macOS).
const { readdirSync } = require('fs');
const { join } = require('path');
const { spawnSync } = require('child_process');

const pasta = __dirname;
const dist = join(pasta, '..', 'dist');
for (const arquivo of readdirSync(pasta).filter((nome) => nome.endsWith('.test.js')).sort()) {
  const r = spawnSync(process.execPath, [join(pasta, arquivo), dist], { stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status ?? 1);
}
