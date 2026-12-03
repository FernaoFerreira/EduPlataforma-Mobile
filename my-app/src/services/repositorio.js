/**
 * Repositório de dados — EduPlataforma Mobile.
 *
 * Única porta de gravação das ações do app: grava as coleções no aparelho e
 * enfileira as operações remotas correspondentes. Nada é enviado ao servidor
 * diretamente; o envio é feito pelo serviço de sincronização, a partir da fila.
 */

import { CHAVES_STORAGE, salvarColecao } from './storage.js';
import { anunciarAlteracao, enfileirarSemSerializar, executarSerializado } from './fila.js';
import { agendarProcessamento, atualizarContagens } from './sincronizacao.js';

/** Construtores de operações remotas (funções puras). */
export const op = {
  criar: (endpoint, registro) => ({ metodo: 'POST', endpoint, registroId: registro.id, corpo: registro }),
  substituir: (endpoint, id, registro) => ({ metodo: 'PUT', endpoint, registroId: id, corpo: registro }),
  alterar: (endpoint, id, alteracao) => ({ metodo: 'PATCH', endpoint, registroId: id, corpo: alteracao }),
  remover: (endpoint, id) => ({ metodo: 'DELETE', endpoint, registroId: id, corpo: null }),
};

export const chaveStorageDe = (nome) => CHAVES_STORAGE[nome.toUpperCase()];

/**
 * Grava coleções e operações como uma unidade, na cadeia de escrita da fila:
 *  1. a fila (se o app fechar no meio, a operação ainda chega ao servidor
 *     e volta no próximo download — o contrário perderia a alteração);
 *  2. as coleções no aparelho.
 * Duas chamadas seguidas gravam na ordem em que foram feitas.
 *
 * @param {{ [nome: string]: object[] }} colecoes - novas listas, por nome (ex.: { cursos })
 * @param {object[]} operacoes - operações criadas com `op`
 */
export async function gravar(colecoes, operacoes = []) {
  anunciarAlteracao();
  await executarSerializado(async () => {
    await enfileirarSemSerializar(operacoes);
    for (const [nome, valor] of Object.entries(colecoes)) {
      await salvarColecao(chaveStorageDe(nome), valor);
    }
  });
  await atualizarContagens();
  agendarProcessamento();
}
