const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { regraPara, decidirAcesso } = require('../src/politicas');

const cliente = { id: 1, tipo: 'cliente' };
const prestador = { id: 2, tipo: 'prestador' };

test('rotas públicas não exigem token', () => {
  assert.equal(decidirAcesso('POST', '/api/auth/login', null).permitido, true);
  assert.equal(decidirAcesso('POST', '/api/auth/registrar', null).permitido, true);
  assert.equal(decidirAcesso('GET', '/api/saude', null).permitido, true);
});

test('rota protegida sem token: 401', () => {
  const d = decidirAcesso('GET', '/api/agendamentos/meus', null);
  assert.equal(d.permitido, false);
  assert.equal(d.status, 401);
});

test('rota exclusiva de prestador: cliente recebe 403 e prestador passa', () => {
  const negado = decidirAcesso('POST', '/api/servicos', cliente);
  assert.equal(negado.permitido, false);
  assert.equal(negado.status, 403);
  assert.match(negado.erro, /prestador/);
  assert.equal(decidirAcesso('POST', '/api/servicos', prestador).permitido, true);
  assert.equal(decidirAcesso('GET', '/api/dashboard/prestador', cliente).status, 403);
});

test('rota exclusiva de cliente: prestador recebe 403', () => {
  assert.equal(decidirAcesso('POST', '/api/agendamentos', prestador).status, 403);
  assert.equal(decidirAcesso('PUT', '/api/agendamentos/7/remarcar', prestador).status, 403);
  assert.equal(decidirAcesso('POST', '/api/agendamentos', cliente).permitido, true);
});

test('rota liberada para os dois perfis', () => {
  assert.equal(decidirAcesso('PUT', '/api/agendamentos/7/cancelar', cliente).permitido, true);
  assert.equal(decidirAcesso('PUT', '/api/agendamentos/7/cancelar', prestador).permitido, true);
  assert.equal(decidirAcesso('GET', '/api/prestadores/3/servicos', cliente).permitido, true);
});

test('o método importa: GET e DELETE no mesmo caminho têm regras diferentes', () => {
  assert.equal(decidirAcesso('GET', '/api/disponibilidade/5', cliente).permitido, true);
  assert.equal(decidirAcesso('DELETE', '/api/disponibilidade/5', cliente).status, 403);
});

test('rota fora da lista exige pelo menos um token válido (negado por padrão)', () => {
  assert.equal(regraPara('GET', '/api/qualquer-coisa'), null);
  assert.equal(decidirAcesso('GET', '/api/qualquer-coisa', null).status, 401);
  assert.equal(decidirAcesso('GET', '/api/qualquer-coisa', cliente).permitido, true); // vira 404 mais adiante
});

test('o preflight do CORS (OPTIONS) nunca é bloqueado', () => {
  assert.equal(decidirAcesso('OPTIONS', '/api/servicos', null).permitido, true);
});

test('toda rota declarada em src/routes tem uma política (a lista não fica desatualizada)', () => {
  const pasta = path.join(__dirname, '..', 'src', 'routes');
  const semPolitica = [];
  for (const arquivo of fs.readdirSync(pasta).filter((f) => f.endsWith('.js'))) {
    const nome = path.basename(arquivo, '.js');
    const codigo = fs.readFileSync(path.join(pasta, arquivo), 'utf8');
    for (const [, metodo, rotaDecl] of codigo.matchAll(/router\.(get|post|put|delete)\(\s*'([^']*)'/g)) {
      const caminho = `/api/${nome}${rotaDecl === '/' ? '' : rotaDecl}`.replace(/:[^/]+/g, '1');
      if (!regraPara(metodo, caminho)) semPolitica.push(`${metodo.toUpperCase()} ${caminho}`);
    }
  }
  assert.deepEqual(semPolitica, []);
});
