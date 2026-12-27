const config = require('./config');
const { criarGerenciadorDeToken } = require('./token');
const { regraPara, decidirAcesso } = require('./politicas');

const tokens = criarGerenciadorDeToken({ segredo: config.jwtSecret, expiraEm: config.jwtExpiresIn });

// Autenticação: lê o token do cabeçalho Authorization e coloca o usuário em req.usuario
function autenticar(req, res, next) {
  if (req.usuario) return next(); // já validado pelo controle de acesso global
  const [esquema, token] = (req.headers.authorization || '').split(' ');
  if (esquema !== 'Bearer' || !token) {
    return res.status(401).json({ erro: 'Faça login para continuar.' });
  }
  try {
    req.usuario = tokens.validar(token); // { id, tipo, nome, iat, exp, iss }
    return next();
  } catch (erro) {
    const expirou = erro.name === 'TokenExpiredError';
    return res.status(401).json({
      erro: expirou ? 'Sessão expirada. Faça login novamente.' : 'Token inválido. Faça login novamente.',
    });
  }
}

// Autorização por perfil, usada também dentro de cada rota como segunda barreira
const exigirTipo = (tipo) => (req, res, next) =>
  req.usuario.tipo === tipo
    ? next()
    : res.status(403).json({ erro: `Esta ação é exclusiva para ${tipo}.` });

// Filtro global: todas as requisições para /api passam por aqui antes de chegar às rotas.
function controleDeAcesso(req, res, next) {
  const caminho = req.baseUrl + req.path;
  const regra = regraPara(req.method, caminho);
  if (req.method === 'OPTIONS' || (regra && regra.publico)) return next();

  return autenticar(req, res, () => {
    const decisao = decidirAcesso(req.method, caminho, req.usuario);
    if (!decisao.permitido) return res.status(decisao.status).json({ erro: decisao.erro });
    return next();
  });
}

module.exports = { autenticar, exigirTipo, controleDeAcesso, tokens };
