/**
 * Fila persistida de operações remotas pendentes — EduPlataforma Mobile.
 *
 * Toda gravação no servidor passa por aqui: a ação grava localmente e
 * enfileira a operação; o serviço de sincronização envia a fila em ordem.
 *
 * Item: { id, metodo, endpoint, registroId, corpo, criadoEm, tentativas, ultimoErro }
 *   metodo: 'POST' | 'PUT' | 'PATCH' | 'DELETE'
 *
 * Itens recusados de forma permanente pelo servidor (4xx) vão para uma lista
 * separada de falhas, para não bloquear a fila nem ser descartados em silêncio.
 *
 * Compactação: há no máximo um item pendente por registro (endpoint + id).
 * Uma nova operação é combinada com a pendente (ver `compactar`).
 *
 * LIMITAÇÃO CONHECIDA: um PUT/PATCH combinado com um POST pendente permanece
 * na posição original do POST. Se o registro passar a referenciar outro
 * criado depois (ex.: curso apontando para uma categoria nova), a referência
 * pode chegar ao servidor antes do registro referenciado. Com o JSON Server
 * isso não causa erro, porque ele não valida chaves estrangeiras.
 */

import { CHAVES_STORAGE, obterItem, salvarItem } from './storage.js';

let contador = 0;
let versao = 0;
let emEnvioId = null;
let cadeia = Promise.resolve();

const novoIdItem = () => `op-${Date.now()}-${contador++}`;

/**
 * Executa `fn` depois de todas as escritas anteriores terminarem. Toda leitura
 * e escrita que altera a fila (e as coleções gravadas junto com ela) passa por
 * esta cadeia, para que duas ações seguidas não sobrescrevam uma à outra.
 */
export function executarSerializado(fn) {
  const resultado = cadeia.then(fn);
  cadeia = resultado.catch(() => {});
  return resultado;
}

const mesmaChave = (a, b) => a.endpoint === b.endpoint && a.registroId === b.registroId;

function novoItem(operacao) {
  return {
    id: operacao.id ?? novoIdItem(),
    metodo: operacao.metodo,
    endpoint: operacao.endpoint,
    registroId: operacao.registroId,
    corpo: operacao.corpo ?? null,
    criadoEm: operacao.criadoEm ?? new Date().toISOString(),
    tentativas: operacao.tentativas ?? 0,
    ultimoErro: operacao.ultimoErro ?? null,
  };
}

/**
 * Combina uma nova operação com a fila (função pura).
 *
 * | Pendente  | Nova   | Resultado                                         |
 * |-----------|--------|---------------------------------------------------|
 * | POST      | PUT    | POST com o corpo do PUT (mantém a posição)        |
 * | POST      | PATCH  | POST com o corpo mesclado (mantém a posição)      |
 * | POST      | DELETE | remove o POST e não enfileira nada                |
 * | PUT       | PUT    | remove o antigo; o novo vai para o fim            |
 * | PUT       | PATCH  | um PUT com o corpo mesclado, no fim               |
 * | PATCH     | PATCH  | um PATCH com os corpos mesclados, no fim          |
 * | PATCH     | PUT    | o PUT substitui, no fim                           |
 * | PUT/PATCH | DELETE | remove os pendentes; o DELETE vai para o fim      |
 *
 * O item em envio (`emEnvio`) nunca é alterado: a nova operação é tratada
 * como se ele já tivesse sido enviado.
 */
export function compactar(fila, operacao, emEnvio = null) {
  const nova = novoItem(operacao);
  const indice = fila.findIndex((item) => item.id !== emEnvio && mesmaChave(item, nova));
  if (indice === -1) return [...fila, nova];

  const anterior = fila[indice];
  const semAnterior = fila.filter((_, i) => i !== indice);

  if (anterior.metodo === 'POST') {
    if (nova.metodo === 'DELETE') return semAnterior;
    if (nova.metodo === 'PUT' || nova.metodo === 'PATCH') {
      const corpo = nova.metodo === 'PUT' ? nova.corpo : { ...anterior.corpo, ...nova.corpo };
      return fila.map((item, i) => (i === indice ? { ...anterior, corpo } : item));
    }
  }

  if (anterior.metodo === 'PUT' || anterior.metodo === 'PATCH') {
    if (nova.metodo === 'PATCH') {
      return [...semAnterior, { ...nova, metodo: anterior.metodo, corpo: { ...anterior.corpo, ...nova.corpo } }];
    }
    if (nova.metodo === 'PUT' || nova.metodo === 'DELETE') {
      return [...semAnterior, nova];
    }
  }

  // Combinações que não ocorrem no app (ex.: DELETE seguido de outra operação):
  // mantém as duas, na ordem.
  return [...fila, nova];
}

/** Recompacta uma lista inteira na ordem em que as operações aconteceram. */
function recompactar(itens, emEnvio) {
  return itens.reduce((acc, item) => compactar(acc, item, emEnvio), []);
}

async function lerLista(chave) {
  const lista = await obterItem(chave);
  return Array.isArray(lista) ? lista : [];
}

export function lerFila() {
  return lerLista(CHAVES_STORAGE.FILA);
}

export function lerFalhas() {
  return lerLista(CHAVES_STORAGE.FILA_FALHAS);
}

/**
 * Versão da fila: muda a cada operação enfileirada. Quem baixa dados do
 * servidor compara a versão antes e depois para saber se surgiu operação nova.
 */
export function versaoFila() {
  return versao;
}

/**
 * Avisa, de forma síncrona, que uma alteração local vai ser enfileirada.
 * O enfileiramento em si é assíncrono; sem este aviso, um download do
 * servidor que termina antes dele poderia sobrescrever a alteração.
 */
export function anunciarAlteracao() {
  versao += 1;
}

/** Marca o item que está sendo enviado (a compactação não o altera). */
export function marcarEmEnvio(itemId) {
  emEnvioId = itemId;
}

/**
 * Acrescenta operações à fila, compactando com as pendentes. Deve ser chamada
 * dentro de `executarSerializado` (o repositório faz isso).
 */
export async function enfileirarSemSerializar(operacoes) {
  if (!operacoes.length) return lerFila();
  const fila = operacoes.reduce(
    (acc, operacao) => compactar(acc, operacao, emEnvioId),
    await lerFila()
  );
  versao += 1;
  await salvarItem(CHAVES_STORAGE.FILA, fila);
  return fila;
}

export function enfileirar(operacoes) {
  return executarSerializado(() => enfileirarSemSerializar(operacoes));
}

export function removerDaFila(itemId) {
  return executarSerializado(async () => {
    const fila = await lerFila();
    await salvarItem(CHAVES_STORAGE.FILA, fila.filter((item) => item.id !== itemId));
  });
}

/** Substitui um item da fila (ex.: POST convertido em PUT). */
export function substituirNaFila(itemId, alteracoes) {
  return executarSerializado(async () => {
    const fila = await lerFila();
    await salvarItem(
      CHAVES_STORAGE.FILA,
      fila.map((item) => (item.id === itemId ? { ...item, ...alteracoes } : item))
    );
  });
}

/** Falha temporária (rede, 5xx): o item continua na fila para nova tentativa. */
export function registrarFalha(itemId, erro) {
  return executarSerializado(async () => {
    const fila = await lerFila();
    await salvarItem(
      CHAVES_STORAGE.FILA,
      fila.map((item) =>
        item.id === itemId
          ? { ...item, tentativas: (item.tentativas ?? 0) + 1, ultimoErro: erro?.message ?? String(erro) }
          : item
      )
    );
  });
}

export function moverParaFalhas(itemId, erro) {
  return executarSerializado(async () => {
    const fila = await lerFila();
    const item = fila.find((i) => i.id === itemId);
    if (!item) return;
    const falhas = await lerFalhas();
    await salvarItem(CHAVES_STORAGE.FILA_FALHAS, [
      ...falhas,
      { ...item, tentativas: (item.tentativas ?? 0) + 1, ultimoErro: erro?.message ?? String(erro) },
    ]);
    await salvarItem(CHAVES_STORAGE.FILA, fila.filter((i) => i.id !== itemId));
  });
}

/**
 * Devolve as falhas para a fila. Elas são mais antigas que tudo o que está
 * pendente (a fila é processada em ordem), então voltam antes das pendentes
 * e são recompactadas com elas: um POST recusado volta antes de um PUT
 * posterior do mesmo registro, em vez de depois dele.
 */
export function devolverFalhas() {
  return executarSerializado(async () => {
    const falhas = await lerFalhas();
    if (!falhas.length) return;
    const fila = recompactar(
      [...falhas.map((f) => ({ ...f, ultimoErro: null })), ...(await lerFila())],
      emEnvioId
    );
    versao += 1;
    await salvarItem(CHAVES_STORAGE.FILA, fila);
    await salvarItem(CHAVES_STORAGE.FILA_FALHAS, []);
  });
}

export function descartarFalhas() {
  return executarSerializado(() => salvarItem(CHAVES_STORAGE.FILA_FALHAS, []));
}

export function limparFila() {
  return executarSerializado(async () => {
    versao += 1;
    await salvarItem(CHAVES_STORAGE.FILA, []);
  });
}

/** Somente para testes: zera o estado em memória do módulo. */
export function redefinirFila() {
  contador = 0;
  versao = 0;
  emEnvioId = null;
  cadeia = Promise.resolve();
}
