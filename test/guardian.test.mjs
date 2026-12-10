// Pruebas del Guardián. Corren con el runner de Node, sin dependencias:
//   node --test test/guardian.test.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { evaluar, rutaSensible, buscarSensible } from '../scripts/guardian-reglas.mjs';

const GUARDIAN = fileURLToPath(new URL('../scripts/guardian.mjs', import.meta.url));

const llamada = (tool_name, tool_input) => ({
  session_id: 'prueba',
  cwd: '/home/ana/proyecto',
  hook_event_name: 'PreToolUse',
  tool_name,
  tool_input,
});

const decision = (tool_name, tool_input) => evaluar(llamada(tool_name, tool_input))?.decision ?? null;

test('Read: bloquea archivos .env y deja pasar las plantillas', () => {
  assert.equal(decision('Read', { file_path: '/home/ana/proyecto/.env' }), 'deny');
  assert.equal(decision('Read', { file_path: '/home/ana/proyecto/.env.local' }), 'deny');
  assert.equal(decision('Read', { file_path: '/home/ana/proyecto/.env.production' }), 'deny');
  assert.equal(decision('Read', { file_path: '/home/ana/proyecto/config/produccion.env' }), 'deny');
  assert.equal(decision('Read', { file_path: '/home/ana/proyecto/.envrc' }), 'deny');
  assert.equal(decision('Read', { file_path: '/home/ana/proyecto/.env.example' }), null);
  assert.equal(decision('Read', { file_path: '/home/ana/proyecto/.env.sample' }), null);
  assert.equal(decision('Read', { file_path: '/home/ana/proyecto/.env.template' }), null);
});

test('Read: deja pasar archivos normales', () => {
  for (const file_path of [
    '/home/ana/proyecto/src/app.js',
    '/home/ana/proyecto/README.md',
    '/home/ana/proyecto/src/env.ts',
    '/home/ana/proyecto/.environment/notas.md',
    '/home/ana/proyecto/docs/keys.md',
    '/home/ana/proyecto/id_ed25519.pub',
    '/home/ana/proyecto/.aws-sam/build.toml',
  ]) {
    assert.equal(decision('Read', { file_path }), null, file_path);
  }
});

test('Read: bloquea llaves privadas, certificados y carpetas de credenciales', () => {
  for (const file_path of [
    '/home/ana/.ssh/id_ed25519',
    '/home/ana/.ssh/config',
    '/home/ana/proyecto/id_rsa',
    '/home/ana/proyecto/certs/servidor.key',
    '/home/ana/proyecto/certs/servidor.pem',
    '/home/ana/proyecto/android/app/release.jks',
    '/home/ana/proyecto/firma.p12',
    '/home/ana/claves/servidor.ppk',
    '/home/ana/.aws/credentials',
    '/home/ana/.kube/config',
    '/home/ana/.gnupg/private-keys-v1.d/abc.key',
    '/home/ana/.config/gh/hosts.yml',
    '/home/ana/.config/gcloud/credentials.db',
    '/home/ana/.docker/config.json',
    '/home/ana/.git-credentials',
    '/home/ana/.netrc',
    '/home/ana/proyecto/.npmrc',
    '/home/ana/proyecto/credentials.json',
  ]) {
    assert.equal(decision('Read', { file_path }), 'deny', file_path);
  }
});

test('Read: entiende rutas de Windows y mayúsculas', () => {
  assert.equal(decision('Read', { file_path: 'C:\\Users\\Ana\\.ssh\\id_ed25519' }), 'deny');
  assert.equal(decision('Read', { file_path: 'C:\\Users\\Ana\\proyecto\\.ENV' }), 'deny');
  assert.equal(decision('Read', { file_path: 'C:\\Users\\Ana\\.aws\\credentials' }), 'deny');
  assert.equal(decision('Read', { file_path: 'C:\\Users\\Ana\\proyecto\\src\\index.ts' }), null);
});

test('Write y Edit: piden confirmación en archivos con secretos', () => {
  assert.equal(decision('Write', { file_path: '/home/ana/proyecto/.env', content: 'A=1' }), 'ask');
  assert.equal(decision('Edit', { file_path: '/home/ana/proyecto/.env.local', old_string: 'a', new_string: 'b' }), 'ask');
  assert.equal(decision('Write', { file_path: '/home/ana/proyecto/.env.example', content: 'A=' }), null);
  assert.equal(decision('Edit', { file_path: '/home/ana/proyecto/src/app.js', old_string: 'a', new_string: 'b' }), null);
});

test('Grep: bloquea búsquedas dentro de archivos con secretos', () => {
  assert.equal(decision('Grep', { pattern: 'API_KEY', path: '/home/ana/proyecto/.env' }), 'deny');
  assert.equal(decision('Grep', { pattern: 'API_KEY', path: '/home/ana/proyecto', glob: '.env*' }), 'deny');
  assert.equal(decision('Grep', { pattern: 'Host', path: '/home/ana/.ssh' }), 'deny');
  assert.equal(decision('Grep', { pattern: 'TODO', path: '/home/ana/proyecto/src', glob: '*.ts' }), null);
  assert.equal(decision('Grep', { pattern: 'TODO' }), null);
});

test('Bash: pide confirmación cuando un comando nombra archivos con secretos', () => {
  for (const command of [
    'cat .env',
    'cat ./.env.local',
    'git add .env',
    'ls -la ~/.ssh',
    'cat ~/.ssh/id_rsa',
    'cat $HOME/.aws/credentials',
    'openssl rsa -in servidor.key -check',
    'cp .env.example .env',
    'type C:\\Users\\Ana\\.ssh\\id_ed25519',
  ]) {
    assert.equal(decision('Bash', { command }), 'ask', command);
  }
});

test('Bash: deja pasar comandos que no nombran archivos con secretos', () => {
  for (const command of [
    'npm test',
    'git status',
    'cat .env.example',
    'node -e "console.log(process.env.HOME)"',
    'echo $HOME',
    'ls src/keys',
    'cat id_ed25519.pub',
    'grep -rn "monkey" src',
  ]) {
    assert.equal(decision('Bash', { command }), null, command);
  }
});

test('PowerShell: misma regla que Bash', () => {
  assert.equal(decision('PowerShell', { command: 'Get-Content .env' }), 'ask');
  assert.equal(decision('PowerShell', { command: 'Get-Content $env:USERPROFILE\\.ssh\\id_ed25519' }), 'ask');
  assert.equal(decision('PowerShell', { command: 'Write-Output $env:PATH' }), null);
});

test('No interviene en otras herramientas ni con entradas raras', () => {
  assert.equal(decision('Glob', { pattern: '**/.env' }), null);
  assert.equal(decision('WebFetch', { url: 'https://example.com/.env' }), null);
  assert.equal(evaluar(null), null);
  assert.equal(evaluar({}), null);
  assert.equal(evaluar({ tool_name: 'Read' }), null);
  assert.equal(evaluar({ tool_name: 'Read', tool_input: {} }), null);
  assert.equal(evaluar({ tool_name: 'Bash', tool_input: { command: 42 } }), null);
});

test('El motivo explica qué encontró y está en español', () => {
  const r = evaluar(llamada('Read', { file_path: '/home/ana/proyecto/.env' }));
  assert.match(r.motivo, /Cabrestero · Guardián bloqueó Read sobre \.env \(parece un archivo \.env\)/);
  assert.match(r.motivo, /No intentes leerlo por otro camino/);
  const p = evaluar(llamada('Bash', { command: 'cat ~/.ssh/id_rsa' }));
  assert.match(p.motivo, /Este comando toca/);
});

test('rutaSensible y buscarSensible devuelven qué coincidió', () => {
  assert.deepEqual(rutaSensible('/a/b/.env'), { nombre: 'un archivo .env', coincidencia: '.env' });
  assert.deepEqual(buscarSensible('openssl x509 -in certs/api.pem'), {
    nombre: 'una llave o un certificado',
    coincidencia: 'api.pem',
  });
  assert.equal(rutaSensible(''), null);
  assert.equal(rutaSensible(undefined), null);
});

// Pruebas del script completo, como lo ejecuta Claude Code.
const correr = (entrada) =>
  spawnSync(process.execPath, [GUARDIAN], { input: entrada, encoding: 'utf8' });

test('Script: responde "deny" en JSON al leer un .env', () => {
  const r = correr(JSON.stringify(llamada('Read', { file_path: '/home/ana/proyecto/.env' })));
  assert.equal(r.status, 0);
  const salida = JSON.parse(r.stdout);
  assert.equal(salida.hookSpecificOutput.hookEventName, 'PreToolUse');
  assert.equal(salida.hookSpecificOutput.permissionDecision, 'deny');
});

test('Script: no imprime nada cuando no hay nada que revisar', () => {
  const r = correr(JSON.stringify(llamada('Read', { file_path: '/home/ana/proyecto/src/app.js' })));
  assert.equal(r.status, 0);
  assert.equal(r.stdout, '');
  assert.equal(r.stderr, '');
});

test('Script: ante una entrada inválida avisa por stderr y sale con 1', () => {
  const r = correr('esto no es JSON');
  assert.equal(r.status, 1);
  assert.equal(r.stdout, '');
  assert.match(r.stderr, /Cabrestero · Guardián no pudo revisar esta llamada/);
});
