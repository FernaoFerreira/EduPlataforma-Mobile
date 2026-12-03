/**
 * Serviço de comunicação com o backend JSON Server — EduPlataforma Mobile.
 *
 * Utiliza a API fetch nativa do React Native para realizar operações CRUD
 * sobre os endpoints REST expostos pelo JSON Server.
 *
 * Segurança de comunicação (Etapa 8):
 * - Suporta configuração por variável de ambiente EXPO_PUBLIC_API_URL.
 * - Exige HTTPS para qualquer servidor remoto; conexões HTTP são permitidas
 *   exclusivamente para endereços de loopback local de desenvolvimento
 *   (localhost, 127.0.0.1 e 10.0.2.2 do emulador Android).
 * - Sanitiza segmentos de endpoint e identificadores contra path traversal.
 */

const HOSTS_LOOPBACK_DEV = new Set(['localhost', '127.0.0.1', '10.0.2.2', '[::1]']);

/**
 * Valida se uma URL de serviço respeita a política de transporte seguro:
 * HTTPS obrigatório para hosts externos; HTTP restrito a loopback local.
 */
export function validarUrlSegura(url, { permitirLoopbackHttp = true } = {}) {
  if (!url || typeof url !== 'string') {
    throw new Error('URL do serviço inválida.');
  }

  let parsed;
  try {
    parsed = new URL(url.trim());
  } catch {
    throw new Error(`URL malformada: "${url}".`);
  }

  const protocolo = parsed.protocol.toLowerCase();
  const hostname = parsed.hostname.toLowerCase();

  if (protocolo === 'https:') {
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  }

  if (protocolo === 'http:' && permitirLoopbackHttp && HOSTS_LOOPBACK_DEV.has(hostname)) {
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  }

  throw new Error(
    `Conexão HTTP insegura bloqueada para "${hostname}". Utilize HTTPS para serviços remotos.`
  );
}

function detectarUrlPadrao() {
  const envUrl =
    typeof process !== 'undefined' && process.env?.EXPO_PUBLIC_API_URL
      ? process.env.EXPO_PUBLIC_API_URL.trim()
      : '';

  if (envUrl) {
    try {
      return validarUrlSegura(envUrl);
    } catch {
      // Caso a variável de ambiente seja inválida, aplica fallback seguro de loopback
    }
  }

  try {
    const RN = require('react-native');
    if (RN && RN.Platform) {
      return RN.Platform.select({
        android: 'http://10.0.2.2:3000',
        ios: 'http://localhost:3000',
        default: 'http://localhost:3000',
      });
    }
  } catch {
    // Ambiente sem react-native (Node.js)
  }
  return 'http://localhost:3000';
}

let baseUrl = detectarUrlPadrao();

/**
 * Permite configurar a URL base da API em tempo de execução,
 * aplicando validação de protocolo seguro (HTTPS para hosts não locais).
 */
export function configurarUrlBase(url) {
  baseUrl = validarUrlSegura(url);
}

export function obterUrlBase() {
  return baseUrl;
}

const TIMEOUT_MS = 8000;

function sanitizarCaminho(endpoint, id) {
  const recurso = String(endpoint || '').replace(/^\/+|\/+$/g, '');
  if (!recurso || recurso.includes('..')) {
    throw new Error('Endpoint inválido.');
  }
  if (id === undefined || id === null) {
    return recurso;
  }
  const idLimpo = String(id).trim();
  if (!idLimpo || idLimpo.includes('/') || idLimpo.includes('..')) {
    throw new Error('Identificador de recurso inválido.');
  }
  return `${recurso}/${encodeURIComponent(idLimpo)}`;
}

/**
 * Wrapper do fetch com timeout, parse de JSON e tratamento de erros.
 *
 * Erros lançados indicam a causa: `erro.rede = true` quando o servidor não
 * respondeu (falha de rede ou tempo esgotado) e `erro.status` com o código
 * HTTP quando respondeu com erro.
 */
async function requisicao(caminho, opcoes = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  let resposta;
  try {
    resposta = await fetch(`${baseUrl}/${caminho}`, {
      ...opcoes,
      headers: {
        'Content-Type': 'application/json',
        ...(opcoes.headers || {}),
      },
      signal: controller.signal,
    });
  } catch (erro) {
    // Falha de rede ou tempo esgotado: o servidor não respondeu.
    const falha = erro.name === 'AbortError'
      ? new Error('Tempo de conexão com o servidor esgotado.')
      : erro;
    falha.rede = true;
    throw falha;
  } finally {
    clearTimeout(timer);
  }

  if (!resposta.ok) {
    const corpo = await resposta.text().catch(() => '');
    const erro = new Error(`HTTP ${resposta.status}: ${corpo || resposta.statusText}`);
    erro.status = resposta.status;
    throw erro;
  }

  const texto = await resposta.text();
  return texto ? JSON.parse(texto) : null;
}

// ---- CRUD genérico por endpoint ----

export function listar(endpoint) {
  return requisicao(sanitizarCaminho(endpoint));
}

export function obterPorId(endpoint, id) {
  return requisicao(sanitizarCaminho(endpoint, id));
}

export function criar(endpoint, dados) {
  return requisicao(sanitizarCaminho(endpoint), {
    method: 'POST',
    body: JSON.stringify(dados),
  });
}

export function atualizar(endpoint, id, dados) {
  return requisicao(sanitizarCaminho(endpoint, id), {
    method: 'PUT',
    body: JSON.stringify({ ...dados, id }),
  });
}

export function atualizarParcial(endpoint, id, dados) {
  return requisicao(sanitizarCaminho(endpoint, id), {
    method: 'PATCH',
    body: JSON.stringify(dados),
  });
}

export function remover(endpoint, id) {
  return requisicao(sanitizarCaminho(endpoint, id), {
    method: 'DELETE',
  });
}

// ---- Endpoints nomeados (compatíveis com db.json) ----

export const ENDPOINTS = {
  CATEGORIAS: 'categorias',
  USUARIOS: 'usuarios',
  CURSOS: 'cursos',
  MODULOS: 'modulos',
  AULAS: 'aulas',
  MATRICULAS: 'matriculas',
  PLANOS: 'planos',
  ASSINATURAS: 'assinaturas',
  PAGAMENTOS: 'pagamentos',
};

/**
 * Busca todas as coleções do backend de uma só vez.
 */
export async function carregarTodosDoBackend() {
  const [
    categorias,
    usuarios,
    cursos,
    modulos,
    aulas,
    matriculas,
    planos,
    assinaturas,
    pagamentos,
  ] = await Promise.all([
    listar(ENDPOINTS.CATEGORIAS),
    listar(ENDPOINTS.USUARIOS),
    listar(ENDPOINTS.CURSOS),
    listar(ENDPOINTS.MODULOS),
    listar(ENDPOINTS.AULAS),
    listar(ENDPOINTS.MATRICULAS),
    listar(ENDPOINTS.PLANOS),
    listar(ENDPOINTS.ASSINATURAS),
    listar(ENDPOINTS.PAGAMENTOS),
  ]);

  return { categorias, usuarios, cursos, modulos, aulas, matriculas, planos, assinaturas, pagamentos };
}

/**
 * Verifica a conectividade com o JSON Server tentando acessar a raiz.
 */
export async function verificarConexao() {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const resp = await fetch(baseUrl, { signal: controller.signal });
    clearTimeout(timer);
    return resp.ok;
  } catch {
    return false;
  }
}
