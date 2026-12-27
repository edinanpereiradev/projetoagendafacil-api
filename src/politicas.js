// Políticas de acesso por endpoint (autenticação e autorização), em um só lugar.
// Regra de cada linha: publico = qualquer um; perfis = só esses perfis; sem nada = qualquer usuário logado.
// Rota que não está na lista exige, no mínimo, um token válido (negado por padrão).
const politicas = [
  // Públicas
  { metodo: 'GET', caminho: '/api/saude', publico: true },
  { metodo: 'POST', caminho: '/api/auth/registrar', publico: true },
  { metodo: 'POST', caminho: '/api/auth/login', publico: true },

  // Qualquer usuário logado
  { metodo: 'GET', caminho: '/api/prestadores' },
  { metodo: 'GET', caminho: '/api/prestadores/:id/servicos' },
  { metodo: 'GET', caminho: '/api/disponibilidade/:idPrestador' },
  { metodo: 'GET', caminho: '/api/agendamentos/horarios-disponiveis' },
  { metodo: 'GET', caminho: '/api/agendamentos/meus' },
  { metodo: 'PUT', caminho: '/api/agendamentos/:id/cancelar' },
  { metodo: 'GET', caminho: '/api/notificacoes' },

  // Somente cliente
  { metodo: 'POST', caminho: '/api/agendamentos', perfis: ['cliente'] },
  { metodo: 'PUT', caminho: '/api/agendamentos/:id/remarcar', perfis: ['cliente'] },

  // Somente prestador
  { metodo: 'POST', caminho: '/api/servicos', perfis: ['prestador'] },
  { metodo: 'DELETE', caminho: '/api/servicos/:id', perfis: ['prestador'] },
  { metodo: 'POST', caminho: '/api/disponibilidade', perfis: ['prestador'] },
  { metodo: 'DELETE', caminho: '/api/disponibilidade/:id', perfis: ['prestador'] },
  { metodo: 'PUT', caminho: '/api/agendamentos/:id/status', perfis: ['prestador'] },
  { metodo: 'GET', caminho: '/api/dashboard/prestador', perfis: ['prestador'] },
];

const compiladas = politicas.map((p) => ({
  ...p,
  regex: new RegExp(`^${p.caminho.replace(/:[^/]+/g, '[^/]+')}/?$`),
}));

function regraPara(metodo, caminho) {
  const m = String(metodo).toUpperCase();
  return compiladas.find((p) => p.metodo === m && p.regex.test(caminho)) || null;
}

// Decide se a requisição pode seguir. usuario = payload do token (ou null/undefined sem token).
function decidirAcesso(metodo, caminho, usuario) {
  if (String(metodo).toUpperCase() === 'OPTIONS') return { permitido: true }; // preflight do CORS
  const regra = regraPara(metodo, caminho);
  if (regra && regra.publico) return { permitido: true };
  if (!usuario) return { permitido: false, status: 401, erro: 'Faça login para continuar.' };
  if (regra && regra.perfis && !regra.perfis.includes(usuario.tipo)) {
    return { permitido: false, status: 403, erro: `Esta ação é exclusiva para ${regra.perfis.join(' ou ')}.` };
  }
  return { permitido: true };
}

module.exports = { politicas, regraPara, decidirAcesso };
