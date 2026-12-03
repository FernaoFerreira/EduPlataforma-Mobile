/**
 * Sincronização com o servidor — EduPlataforma Mobile.
 *
 * Fonte única de verdade do estado "online" e responsável por:
 *  - enviar a fila de operações pendentes, em ordem (processarFila);
 *  - baixar os dados do servidor, só quando não há nada pendente (sincronizar);
 *  - verificar a conexão periodicamente (iniciarMonitoramento).
 *
 * Regras de envio de cada item da fila:
 *  - 2xx: sai da fila. DELETE com 404 também (o registro já não existe).
 *  - Falha de rede ou tempo esgotado: o item fica, a fila para, online = false.
 *  - 5xx: o item fica e a fila para; a próxima verificação tenta de novo.
 *  - Outro 4xx: o item vai para a lista de falhas e a fila continua.
 *  - POST com erro que não é de rede: se o registro já existe no servidor
 *    (resposta perdida de um envio anterior), o item é reenviado como PUT.
 */

import {
  criar as apiCriar,
  atualizar as apiAtualizar,
  atualizarParcial as apiPatch,
  remover as apiRemover,
  obterPorId,
  carregarTodosDoBackend,
  verificarConexao,
} from './api.js';
import { salvarTodosOsDados } from './storage.js';
import {
  lerFila,
  lerFalhas,
  versaoFila,
  marcarEmEnvio,
  removerDaFila,
  substituirNaFila,
  registrarFalha,
  moverParaFalhas,
  executarSerializado,
} from './fila.js';

const ESTADO_INICIAL = {
  online: false,
  sincronizando: false,
  pendentes: 0,
  falhas: 0,
  ultimaSincronizacao: null,
};

let estado = ESTADO_INICIAL;
const ouvintes = new Set();
let processando = null;
let processamentoAgendado = false;
const monitores = new Set();

function atualizarEstado(parcial) {
  const mudou = Object.keys(parcial).some((chave) => estado[chave] !== parcial[chave]);
  if (!mudou) return;
  estado = { ...estado, ...parcial };
  ouvintes.forEach((ouvinte) => ouvinte());
}

/** Estado atual (mesmo objeto enquanto nada mudar, como pede useSyncExternalStore). */
export function obterEstado() {
  return estado;
}

export function assinar(ouvinte) {
  ouvintes.add(ouvinte);
  return () => ouvintes.delete(ouvinte);
}

export function definirOnline(valor) {
  atualizarEstado({ online: Boolean(valor) });
}

/** Recalcula os totais de pendentes e falhas a partir do armazenamento. */
export async function atualizarContagens() {
  const [fila, falhas] = await Promise.all([lerFila(), lerFalhas()]);
  atualizarEstado({ pendentes: fila.length, falhas: falhas.length });
  return { pendentes: fila.length, falhas: falhas.length };
}

function enviar(item) {
  switch (item.metodo) {
    case 'POST':
      return apiCriar(item.endpoint, item.corpo);
    case 'PUT':
      return apiAtualizar(item.endpoint, item.registroId, item.corpo);
    case 'PATCH':
      return apiPatch(item.endpoint, item.registroId, item.corpo);
    case 'DELETE':
      return apiRemover(item.endpoint, item.registroId);
    default:
      return Promise.reject(Object.assign(new Error(`Método desconhecido: ${item.metodo}`), { status: 400 }));
  }
}

// Um POST pode ter sido aplicado mesmo sem a resposta chegar ao app.
async function postJaAplicado(item) {
  try {
    await obterPorId(item.endpoint, item.registroId);
    return true;
  } catch (erro) {
    if (erro.rede) throw erro;
    return false;
  }
}

async function processarPassada() {
  let enviados = 0;

  for (;;) {
    const [item] = await lerFila();
    if (!item) return { enviados, interrompido: false };

    marcarEmEnvio(item.id);
    try {
      await enviar(item);
      await removerDaFila(item.id);
      enviados += 1;
      continue;
    } catch (erroEnvio) {
      let erro = erroEnvio;

      if (item.metodo === 'DELETE' && erro.status === 404) {
        await removerDaFila(item.id);
        enviados += 1;
        continue;
      }

      if (item.metodo === 'POST' && !erro.rede) {
        try {
          if (await postJaAplicado(item)) {
            await substituirNaFila(item.id, { metodo: 'PUT' });
            continue;
          }
        } catch (erroConsulta) {
          erro = erroConsulta;
        }
      }

      if (erro.rede) {
        await registrarFalha(item.id, erro);
        definirOnline(false);
        return { enviados, interrompido: true, erro };
      }

      if (!erro.status || erro.status >= 500) {
        await registrarFalha(item.id, erro);
        return { enviados, interrompido: true, erro };
      }

      console.warn(
        `[Sincronização] Servidor recusou ${item.metodo} ${item.endpoint}/${item.registroId}:`,
        erro.message
      );
      await moverParaFalhas(item.id, erro);
    } finally {
      marcarEmEnvio(null);
    }
  }
}

/**
 * Envia a fila em ordem até esvaziar ou até uma falha temporária.
 * Chamadas simultâneas compartilham a mesma execução; itens enfileirados
 * durante o envio entram na mesma passada.
 */
export function processarFila() {
  if (processando) return processando;
  processando = (async () => {
    try {
      const resultado = await processarPassada();
      const { pendentes } = await atualizarContagens();
      return { ...resultado, pendentes };
    } finally {
      processando = null;
    }
  })();
  return processando;
}

/** Envia a fila em seguida, se estiver online. Várias chamadas viram uma. */
export function agendarProcessamento() {
  if (!estado.online || processamentoAgendado) return;
  processamentoAgendado = true;
  Promise.resolve().then(() => {
    processamentoAgendado = false;
    processarFila().catch((erro) => console.warn('[Sincronização] Falha ao processar a fila:', erro.message));
  });
}

const TENTATIVAS_DOWNLOAD = 3;

/**
 * Envia a fila e, se nada ficou pendente nem foi recusado, baixa os dados do
 * servidor e os entrega a `aoReceberDados` (que substitui os dados locais).
 *
 * @returns {Promise<{ sucesso: boolean, pendentes: number, erro?: string, dados?: object }>}
 */
export async function sincronizar({ aoReceberDados } = {}) {
  atualizarEstado({ sincronizando: true });
  try {
    for (let tentativa = 0; tentativa < TENTATIVAS_DOWNLOAD; tentativa += 1) {
      const envio = await processarFila();
      if (envio.interrompido) {
        return { sucesso: false, pendentes: envio.pendentes, erro: envio.erro?.message };
      }

      const { pendentes, falhas } = await atualizarContagens();
      if (falhas > 0) {
        return {
          sucesso: false,
          pendentes,
          erro: `${falhas} alteração(ões) recusada(s) pelo servidor. Revise-as antes de baixar os dados do servidor.`,
        };
      }
      if (pendentes > 0) continue;

      const versaoAntes = versaoFila();
      let dados;
      try {
        dados = await carregarTodosDoBackend();
      } catch (erro) {
        if (erro.rede) definirOnline(false);
        return { sucesso: false, pendentes, erro: erro.message };
      }
      definirOnline(true);

      // Aplica dentro da cadeia de escrita: nenhuma gravação local fica
      // entre a verificação da versão e a substituição dos dados.
      const aplicado = await executarSerializado(async () => {
        if (versaoFila() !== versaoAntes) return false;
        const filaAtual = await lerFila();
        if (filaAtual.length > 0 || versaoFila() !== versaoAntes) return false;
        aoReceberDados?.(dados);
        await salvarTodosOsDados(dados);
        return true;
      });

      if (aplicado) {
        atualizarEstado({ ultimaSincronizacao: new Date().toISOString() });
        return { sucesso: true, pendentes: 0, dados };
      }
      // Surgiu alteração local durante o download: envia e tenta de novo.
    }

    const { pendentes } = await atualizarContagens();
    return {
      sucesso: false,
      pendentes,
      erro: 'Houve novas alterações durante a sincronização. Tente novamente.',
    };
  } finally {
    atualizarEstado({ sincronizando: false });
  }
}

/**
 * Verifica a conexão a cada `intervaloMs`.
 *  - Conexão voltou: sincroniza (envia a fila e baixa os dados).
 *  - Continua online com pendências: envia a fila (nova tentativa após 5xx).
 *
 * @returns {() => void} função que para o monitoramento
 */
export function iniciarMonitoramento({ intervaloMs = 30000, aoReceberDados } = {}) {
  let verificando = false;

  const verificar = async () => {
    if (verificando) return;
    verificando = true;
    try {
      const estavaOnline = estado.online;
      const conectado = await verificarConexao();
      definirOnline(conectado);
      if (!conectado) return;
      if (!estavaOnline) {
        await sincronizar({ aoReceberDados });
      } else if ((await lerFila()).length > 0) {
        await processarFila();
      }
    } catch (erro) {
      console.warn('[Sincronização] Falha na verificação periódica:', erro.message);
    } finally {
      verificando = false;
    }
  };

  const intervalo = setInterval(verificar, intervaloMs);
  if (typeof intervalo?.unref === 'function') intervalo.unref();
  monitores.add(intervalo);

  return () => {
    clearInterval(intervalo);
    monitores.delete(intervalo);
  };
}

/** Somente para testes: zera o estado em memória do módulo. */
export function redefinirSincronizacao() {
  monitores.forEach((intervalo) => clearInterval(intervalo));
  monitores.clear();
  estado = ESTADO_INICIAL;
  processando = null;
  processamentoAgendado = false;
}
