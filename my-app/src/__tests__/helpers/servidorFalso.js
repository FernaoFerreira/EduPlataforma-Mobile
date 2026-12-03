/**
 * JSON Server falso, em memória, para os testes de sincronização.
 * Substitui `global.fetch` e registra cada requisição como "MÉTODO caminho".
 *
 *   const servidor = instalarServidorFalso({ cursos: [...] });
 *   servidor.ficarFora();                        // toda requisição falha por rede
 *   servidor.falharProxima({ metodo: 'PUT', status: 500 });
 *   servidor.falharProxima({ metodo: 'POST', perderResposta: true }); // aplica e "perde" a resposta
 *   servidor.escritas();                         // requisições que não são GET
 */

const erroDeRede = () => new TypeError('Network request failed');

function resposta(status, corpo) {
  const texto = typeof corpo === 'string' ? corpo : JSON.stringify(corpo);
  return { ok: status >= 200 && status < 300, status, statusText: '', text: async () => texto };
}

export function instalarServidorFalso(dadosIniciais = {}) {
  const db = JSON.parse(JSON.stringify(dadosIniciais));
  const requisicoes = [];
  const falhasProgramadas = [];
  let disponivel = true;
  let aoReceber = null;

  function aplicar(metodo, caminho, corpoTexto) {
    if (caminho === '') return resposta(200, {});
    const [colecao, idCodificado] = caminho.split('/');
    const id = idCodificado ? decodeURIComponent(idCodificado) : null;
    const lista = db[colecao] ?? (db[colecao] = []);
    const indice = id ? lista.findIndex((r) => r.id === id) : -1;
    const corpo = corpoTexto ? JSON.parse(corpoTexto) : null;

    switch (metodo) {
      case 'GET':
        if (!id) return resposta(200, lista);
        return indice >= 0 ? resposta(200, lista[indice]) : resposta(404, {});
      case 'POST':
        // Como o JSON Server: id repetido é erro interno.
        if (lista.some((r) => r.id === corpo.id)) return resposta(500, 'Error: Insert failed, duplicate id');
        lista.push(corpo);
        return resposta(201, corpo);
      case 'PUT':
        if (indice < 0) return resposta(404, {});
        lista[indice] = { ...corpo, id };
        return resposta(200, lista[indice]);
      case 'PATCH':
        if (indice < 0) return resposta(404, {});
        lista[indice] = { ...lista[indice], ...corpo, id };
        return resposta(200, lista[indice]);
      case 'DELETE':
        if (indice < 0) return resposta(404, {});
        lista.splice(indice, 1);
        return resposta(200, {});
      default:
        return resposta(405, {});
    }
  }

  const fetchFalso = jest.fn(async (url, opcoes = {}) => {
    const metodo = opcoes.method || 'GET';
    const caminho = String(url).replace(/^https?:\/\/[^/]+\/?/, '');
    requisicoes.push(`${metodo} ${caminho}`.trim());
    if (aoReceber) await aoReceber(metodo, caminho);
    if (!disponivel) throw erroDeRede();

    const indice = falhasProgramadas.findIndex(
      (f) => (!f.metodo || f.metodo === metodo) && (!f.caminho || f.caminho === caminho)
    );
    if (indice >= 0) {
      const [falha] = falhasProgramadas.splice(indice, 1);
      if (falha.rede) throw erroDeRede();
      if (falha.perderResposta) {
        aplicar(metodo, caminho, opcoes.body);
        throw erroDeRede();
      }
      return resposta(falha.status, falha.corpo ?? 'erro simulado');
    }
    return aplicar(metodo, caminho, opcoes.body);
  });

  global.fetch = fetchFalso;

  return {
    db,
    fetch: fetchFalso,
    requisicoes,
    escritas: () => requisicoes.filter((r) => !r.startsWith('GET')),
    ficarFora: () => {
      disponivel = false;
    },
    voltar: () => {
      disponivel = true;
    },
    falharProxima: (falha) => {
      falhasProgramadas.push(falha);
    },
    /** Executa `fn(metodo, caminho)` antes de responder cada requisição. */
    aoReceberRequisicao: (fn) => {
      aoReceber = fn;
    },
  };
}
