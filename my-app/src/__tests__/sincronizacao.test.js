import { waitFor } from '@testing-library/react-native';
import { instalarServidorFalso } from './helpers/servidorFalso';
import { enfileirar, lerFila, lerFalhas, anunciarAlteracao } from '../services/fila';
import {
  obterEstado,
  assinar,
  definirOnline,
  processarFila,
  sincronizar,
  iniciarMonitoramento,
} from '../services/sincronizacao';

const curso = (id, titulo = id) => ({ id, titulo });
const put = (id, corpo) => ({ metodo: 'PUT', endpoint: 'cursos', registroId: id, corpo: { id, ...corpo } });
const post = (registro) => ({ metodo: 'POST', endpoint: 'cursos', registroId: registro.id, corpo: registro });
const del = (id) => ({ metodo: 'DELETE', endpoint: 'cursos', registroId: id, corpo: null });

describe('sincronizacao — envio da fila', () => {
  let servidor;
  let avisos;

  beforeEach(() => {
    servidor = instalarServidorFalso({ cursos: [curso('a'), curso('b'), curso('c')] });
    avisos = jest.spyOn(console, 'warn').mockImplementation(() => {});
    definirOnline(true);
  });

  afterEach(() => {
    avisos.mockRestore();
  });

  it('envia em ordem, aplica no servidor e tira da fila o que foi enviado', async () => {
    await enfileirar([put('a', { titulo: 'A2' }), post(curso('d')), del('c')]);

    const resultado = await processarFila();

    expect(resultado).toEqual(expect.objectContaining({ enviados: 3, interrompido: false, pendentes: 0 }));
    expect(servidor.escritas()).toEqual(['PUT cursos/a', 'POST cursos', 'DELETE cursos/c']);
    expect(servidor.db.cursos.map((c) => c.id)).toEqual(['a', 'b', 'd']);
    expect(servidor.db.cursos[0].titulo).toBe('A2');
    expect(await lerFila()).toEqual([]);
    expect(obterEstado().pendentes).toBe(0);
  });

  it('erro de rede interrompe, mantém o item e marca offline', async () => {
    servidor.ficarFora();
    await enfileirar([put('a', { titulo: 'A2' }), put('b', { titulo: 'B2' })]);

    const resultado = await processarFila();

    expect(resultado.interrompido).toBe(true);
    expect(resultado.erro.rede).toBe(true);
    const fila = await lerFila();
    expect(fila.map((i) => i.registroId)).toEqual(['a', 'b']);
    expect(fila[0].tentativas).toBe(1);
    expect(obterEstado().online).toBe(false);
    expect(servidor.escritas()).toEqual(['PUT cursos/a']);
  });

  it('5xx interrompe e mantém o item, sem marcar offline', async () => {
    servidor.falharProxima({ metodo: 'PUT', status: 500 });
    await enfileirar([put('a', { titulo: 'A2' }), put('b', { titulo: 'B2' })]);

    const resultado = await processarFila();

    expect(resultado.interrompido).toBe(true);
    expect((await lerFila()).map((i) => i.registroId)).toEqual(['a', 'b']);
    expect(obterEstado().online).toBe(true);
    expect(servidor.db.cursos[1].titulo).toBe('b');
  });

  it('DELETE com 404 conta como sucesso', async () => {
    await enfileirar([del('inexistente'), put('a', { titulo: 'A2' })]);

    const resultado = await processarFila();

    expect(resultado.interrompido).toBe(false);
    expect(await lerFila()).toEqual([]);
    expect(servidor.db.cursos[0].titulo).toBe('A2');
  });

  it('4xx vai para as falhas, é registrado no console e a fila continua', async () => {
    servidor.falharProxima({ metodo: 'PUT', caminho: 'cursos/a', status: 400, corpo: 'titulo inválido' });
    await enfileirar([put('a', { titulo: '' }), put('b', { titulo: 'B2' })]);

    const resultado = await processarFila();

    expect(resultado.interrompido).toBe(false);
    expect(await lerFila()).toEqual([]);
    const falhas = await lerFalhas();
    expect(falhas).toHaveLength(1);
    expect(falhas[0]).toEqual(expect.objectContaining({ registroId: 'a', ultimoErro: 'HTTP 400: titulo inválido' }));
    expect(obterEstado().falhas).toBe(1);
    expect(avisos).toHaveBeenCalledWith(expect.stringContaining('PUT cursos/a'), 'HTTP 400: titulo inválido');
    expect(servidor.db.cursos[1].titulo).toBe('B2');
  });

  it('POST reenviado após resposta perdida vira PUT, sem duplicar o registro', async () => {
    servidor.falharProxima({ metodo: 'POST', perderResposta: true });
    await enfileirar([post(curso('d', 'Novo'))]);

    const primeira = await processarFila();
    expect(primeira.interrompido).toBe(true);
    expect(servidor.db.cursos.filter((c) => c.id === 'd')).toHaveLength(1);

    definirOnline(true);
    const segunda = await processarFila();

    expect(segunda.interrompido).toBe(false);
    expect(servidor.escritas()).toEqual(['POST cursos', 'POST cursos', 'PUT cursos/d']);
    expect(servidor.db.cursos.filter((c) => c.id === 'd')).toHaveLength(1);
    expect(await lerFila()).toEqual([]);
    expect(await lerFalhas()).toEqual([]);
  });

  it('chamadas simultâneas compartilham a mesma execução e itens novos entram nela', async () => {
    await enfileirar([put('a', { titulo: 'A2' })]);

    const primeira = processarFila();
    const segunda = processarFila();
    expect(segunda).toBe(primeira);
    await enfileirar([put('b', { titulo: 'B2' })]);
    await primeira;

    expect(servidor.escritas()).toEqual(['PUT cursos/a', 'PUT cursos/b']);
    expect(await lerFila()).toEqual([]);
  });

  it('assinar avisa quando o estado online muda', () => {
    const ouvinte = jest.fn();
    const cancelar = assinar(ouvinte);

    definirOnline(true); // já estava online: nada muda
    expect(ouvinte).not.toHaveBeenCalled();
    definirOnline(false);
    expect(ouvinte).toHaveBeenCalledTimes(1);
    expect(obterEstado().online).toBe(false);

    cancelar();
    definirOnline(true);
    expect(ouvinte).toHaveBeenCalledTimes(1);
  });
});

describe('sincronizacao — download do servidor', () => {
  let servidor;
  let avisos;

  beforeEach(() => {
    servidor = instalarServidorFalso({ cursos: [curso('a'), curso('b')] });
    avisos = jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    avisos.mockRestore();
  });

  it('com a fila vazia, baixa os dados, entrega ao contexto e marca online', async () => {
    const aoReceberDados = jest.fn();

    const resultado = await sincronizar({ aoReceberDados });

    expect(resultado.sucesso).toBe(true);
    expect(aoReceberDados).toHaveBeenCalledTimes(1);
    expect(aoReceberDados.mock.calls[0][0].cursos.map((c) => c.id)).toEqual(['a', 'b']);
    expect(obterEstado()).toEqual(expect.objectContaining({ online: true, sincronizando: false }));
    expect(obterEstado().ultimaSincronizacao).toEqual(expect.any(String));
  });

  it('envia a fila antes de baixar: o download já traz as alterações', async () => {
    await enfileirar([put('a', { titulo: 'Editado offline' })]);
    const aoReceberDados = jest.fn();

    await sincronizar({ aoReceberDados });

    const indicePut = servidor.requisicoes.indexOf('PUT cursos/a');
    const indiceGet = servidor.requisicoes.indexOf('GET cursos');
    expect(indicePut).toBeGreaterThanOrEqual(0);
    expect(indicePut).toBeLessThan(indiceGet);
    expect(aoReceberDados.mock.calls[0][0].cursos[0].titulo).toBe('Editado offline');
  });

  it('não substitui os dados locais quando a fila não esvazia', async () => {
    servidor.falharProxima({ metodo: 'PUT', status: 503 });
    await enfileirar([put('a', { titulo: 'Editado offline' })]);
    const aoReceberDados = jest.fn();

    const resultado = await sincronizar({ aoReceberDados });

    expect(resultado).toEqual(expect.objectContaining({ sucesso: false, pendentes: 1 }));
    expect(aoReceberDados).not.toHaveBeenCalled();
    expect(servidor.requisicoes).not.toContain('GET cursos');
  });

  it('não substitui os dados locais quando há falhas permanentes', async () => {
    servidor.falharProxima({ metodo: 'POST', status: 400 });
    servidor.falharProxima({ metodo: 'GET', caminho: 'cursos/d', status: 404 });
    await enfileirar([post(curso('d', 'Recusado'))]);
    const aoReceberDados = jest.fn();

    const resultado = await sincronizar({ aoReceberDados });

    expect(resultado.sucesso).toBe(false);
    expect(resultado.erro).toMatch(/1 alteração\(ões\) recusada\(s\)/);
    expect(aoReceberDados).not.toHaveBeenCalled();
    expect(servidor.requisicoes).not.toContain('GET cursos');
    expect(obterEstado().falhas).toBe(1);
  });

  it('descarta o download se uma alteração local surgir durante ele, envia e baixa de novo', async () => {
    let interferiu = false;
    servidor.aoReceberRequisicao(async (metodo, caminho) => {
      if (metodo === 'GET' && caminho === 'cursos' && !interferiu) {
        interferiu = true;
        anunciarAlteracao();
        await enfileirar([put('b', { titulo: 'Durante o download' })]);
      }
    });
    const aoReceberDados = jest.fn();

    const resultado = await sincronizar({ aoReceberDados });

    expect(resultado.sucesso).toBe(true);
    expect(aoReceberDados).toHaveBeenCalledTimes(1);
    expect(aoReceberDados.mock.calls[0][0].cursos[1].titulo).toBe('Durante o download');
    const getsCursos = servidor.requisicoes.filter((r) => r === 'GET cursos');
    expect(getsCursos).toHaveLength(2);
    expect(servidor.requisicoes.indexOf('PUT cursos/b')).toBeLessThan(servidor.requisicoes.lastIndexOf('GET cursos'));
  });
});

describe('sincronizacao — monitoramento periódico', () => {
  let servidor;
  let avisos;
  let parar;

  beforeEach(() => {
    jest.useFakeTimers();
    servidor = instalarServidorFalso({ cursos: [curso('a')] });
    avisos = jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    parar?.();
    jest.useRealTimers();
    avisos.mockRestore();
  });

  it('quando a conexão volta, envia a fila e baixa os dados', async () => {
    definirOnline(false);
    await enfileirar([put('a', { titulo: 'Offline' })]);
    const aoReceberDados = jest.fn();
    parar = iniciarMonitoramento({ intervaloMs: 30000, aoReceberDados });

    await jest.advanceTimersByTimeAsync(30000);

    await waitFor(() => expect(aoReceberDados).toHaveBeenCalledTimes(1));
    expect(obterEstado().online).toBe(true);
    expect(servidor.db.cursos[0].titulo).toBe('Offline');
    expect(await lerFila()).toEqual([]);
  });

  it('online com pendências após 5xx: a verificação seguinte tenta de novo e esvazia a fila', async () => {
    definirOnline(true);
    servidor.falharProxima({ metodo: 'PUT', status: 500 });
    await enfileirar([put('a', { titulo: 'Depois do 500' })]);

    const primeira = await processarFila();
    expect(primeira.interrompido).toBe(true);
    expect(await lerFila()).toHaveLength(1);

    parar = iniciarMonitoramento({ intervaloMs: 30000 });
    await jest.advanceTimersByTimeAsync(30000);

    await waitFor(async () => expect(await lerFila()).toEqual([]));
    expect(servidor.db.cursos[0].titulo).toBe('Depois do 500');
    expect(servidor.escritas()).toEqual(['PUT cursos/a', 'PUT cursos/a']);
  });

  it('sem conexão, a verificação só mantém offline', async () => {
    definirOnline(true);
    servidor.ficarFora();
    parar = iniciarMonitoramento({ intervaloMs: 30000 });

    await jest.advanceTimersByTimeAsync(30000);

    await waitFor(() => expect(obterEstado().online).toBe(false));
    expect(servidor.escritas()).toEqual([]);
  });
});
