// Geração e validação do token JWT (stateless): o servidor não guarda sessão.
// Toda a informação para provar quem é o usuário vai dentro do token, assinado com a chave secreta.
const jwt = require('jsonwebtoken');

const ALGORITMO = 'HS256'; // fixado na assinatura e na validação (impede o ataque "alg: none")
const EMISSOR = 'agendafacil-api';

function criarGerenciadorDeToken({ segredo, expiraEm = '24h' }) {
  if (!segredo) throw new Error('É preciso informar o segredo do token.');

  return {
    // Payload (claims): id, perfil e nome. O jsonwebtoken acrescenta iat (emissão) e exp (vencimento).
    gerar(usuario) {
      return jwt.sign(
        { id: usuario.id, tipo: usuario.tipo, nome: usuario.nome },
        segredo,
        { algorithm: ALGORITMO, expiresIn: expiraEm, issuer: EMISSOR }
      );
    },
    // Lança erro se a assinatura, o emissor, o algoritmo ou a validade não conferirem
    validar(token) {
      return jwt.verify(token, segredo, { algorithms: [ALGORITMO], issuer: EMISSOR });
    },
  };
}

module.exports = { criarGerenciadorDeToken, ALGORITMO, EMISSOR };
