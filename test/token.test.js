const test = require('node:test');
const assert = require('node:assert/strict');

let jwt = null;
try { jwt = require('jsonwebtoken'); } catch { /* dependências não instaladas: os testes são pulados */ }
const opcoes = { skip: jwt ? false : 'rode npm install para executar os testes de token' };

const { criarGerenciadorDeToken } = jwt ? require('../src/token') : {};
const usuario = { id: 7, tipo: 'cliente', nome: 'Juliana' };
const SEGREDO = 'um-segredo-de-teste-com-mais-de-32-caracteres';

test('token gerado é validado e traz id, tipo, nome, emissão e vencimento', opcoes, () => {
  const tokens = criarGerenciadorDeToken({ segredo: SEGREDO, expiraEm: '24h' });
  const payload = tokens.validar(tokens.gerar(usuario));
  assert.equal(payload.id, 7);
  assert.equal(payload.tipo, 'cliente');
  assert.equal(payload.nome, 'Juliana');
  assert.equal(payload.iss, 'agendafacil-api');
  assert.equal(payload.exp - payload.iat, 24 * 60 * 60);
});

test('o token não carrega senha nem hash', opcoes, () => {
  const tokens = criarGerenciadorDeToken({ segredo: SEGREDO });
  const token = tokens.gerar({ ...usuario, senha: '123456', senha_hash: '$2a$10$xxxx' });
  const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
  assert.deepEqual(Object.keys(payload).sort(), ['exp', 'iat', 'id', 'iss', 'nome', 'tipo']);
});

test('token assinado com outra chave é recusado', opcoes, () => {
  const outro = criarGerenciadorDeToken({ segredo: 'outra-chave-completamente-diferente-123456' });
  const tokens = criarGerenciadorDeToken({ segredo: SEGREDO });
  assert.throws(() => tokens.validar(outro.gerar(usuario)), { name: 'JsonWebTokenError' });
});

test('token adulterado é recusado', opcoes, () => {
  const tokens = criarGerenciadorDeToken({ segredo: SEGREDO });
  const [h, p, s] = tokens.gerar(usuario).split('.');
  const payloadFalso = Buffer.from(JSON.stringify({ id: 7, tipo: 'prestador', nome: 'Juliana', iss: 'agendafacil-api' })).toString('base64url');
  assert.throws(() => tokens.validar(`${h}.${payloadFalso}.${s}`), { name: 'JsonWebTokenError' });
});

test('token expirado é recusado como TokenExpiredError', opcoes, () => {
  const tokens = criarGerenciadorDeToken({ segredo: SEGREDO, expiraEm: -10 });
  assert.throws(() => tokens.validar(tokens.gerar(usuario)), { name: 'TokenExpiredError' });
});

test('token com algoritmo "none" (sem assinatura) é recusado', opcoes, () => {
  const tokens = criarGerenciadorDeToken({ segredo: SEGREDO });
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const semAssinatura = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ id: 7, tipo: 'prestador', iss: 'agendafacil-api' })}.`;
  assert.throws(() => tokens.validar(semAssinatura));
});

test('é obrigatório informar o segredo', opcoes, () => {
  assert.throws(() => criarGerenciadorDeToken({}), /segredo/);
});
