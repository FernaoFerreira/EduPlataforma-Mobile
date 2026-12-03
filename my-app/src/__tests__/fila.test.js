import {
  compactar,
  enfileirar,
  lerFila,
  lerFalhas,
  versaoFila,
  marcarEmEnvio,
  moverParaFalhas,
  registrarFalha,
  devolverFalhas,
  descartarFalhas,
  limparFila,
} from '../services/fila';

const op = (metodo, registroId, corpo = null, endpoint = 'cursos') => ({ metodo, endpoint, registroId, corpo });
const resumo = (fila) => fila.map((i) => `${i.metodo} ${i.endpoint}/${i.registroId}`);

describe('fila — compactação (função pura)', () => {
  const base = (operacoes) => operacoes.reduce((acc, o) => compactar(acc, o), []);

  it('registros diferentes ficam na ordem em que foram enfileirados', () => {
    const fila = base([op('PUT', 'a', {}), op('PATCH', 'b', {}), op('DELETE', 'c')]);
    expect(resumo(fila)).toEqual(['PUT cursos/a', 'PATCH cursos/b', 'DELETE cursos/c']);
  });

  it('o mesmo id em endpoints diferentes não é combinado', () => {
    const fila = base([op('PUT', 'x', {}, 'cursos'), op('PUT', 'x', {}, 'modulos')]);
    expect(fila).toHaveLength(2);
  });

  it('POST + PUT: continua POST, com o corpo do PUT e na posição original', () => {
    const fila = base([op('POST', 'a', { t: 1, x: 1 }), op('PUT', 'b', {}), op('PUT', 'a', { t: 2 })]);
    expect(resumo(fila)).toEqual(['POST cursos/a', 'PUT cursos/b']);
    expect(fila[0].corpo).toEqual({ t: 2 });
  });

  it('POST + PATCH: continua POST, com o corpo mesclado', () => {
    const fila = base([op('POST', 'a', { t: 1, x: 1 }), op('PATCH', 'a', { t: 2 })]);
    expect(resumo(fila)).toEqual(['POST cursos/a']);
    expect(fila[0].corpo).toEqual({ t: 2, x: 1 });
  });

  it('POST + DELETE: os dois somem (criar e excluir offline não envia nada)', () => {
    const fila = base([op('POST', 'a', {}), op('PUT', 'b', {}), op('DELETE', 'a')]);
    expect(resumo(fila)).toEqual(['PUT cursos/b']);
  });

  it('PUT + PUT: fica só o último, no fim', () => {
    const fila = base([op('PUT', 'a', { t: 1 }), op('PUT', 'b', {}), op('PUT', 'a', { t: 2 })]);
    expect(resumo(fila)).toEqual(['PUT cursos/b', 'PUT cursos/a']);
    expect(fila[1].corpo).toEqual({ t: 2 });
  });

  it('PUT + PATCH: um PUT com o corpo mesclado, no fim', () => {
    const fila = base([op('PUT', 'a', { t: 1, x: 1 }), op('PUT', 'b', {}), op('PATCH', 'a', { t: 2 })]);
    expect(resumo(fila)).toEqual(['PUT cursos/b', 'PUT cursos/a']);
    expect(fila[1].corpo).toEqual({ t: 2, x: 1 });
  });

  it('PATCH + PATCH: um PATCH com os corpos mesclados, no fim', () => {
    const fila = base([op('PATCH', 'a', { x: 1 }), op('PUT', 'b', {}), op('PATCH', 'a', { y: 2 })]);
    expect(resumo(fila)).toEqual(['PUT cursos/b', 'PATCH cursos/a']);
    expect(fila[1].corpo).toEqual({ x: 1, y: 2 });
  });

  it('PATCH + PUT: o PUT substitui, no fim', () => {
    const fila = base([op('PATCH', 'a', { x: 1 }), op('PUT', 'b', {}), op('PUT', 'a', { t: 9 })]);
    expect(resumo(fila)).toEqual(['PUT cursos/b', 'PUT cursos/a']);
    expect(fila[1].corpo).toEqual({ t: 9 });
  });

  it('PUT/PATCH + DELETE: remove os pendentes e o DELETE vai para o fim', () => {
    const viaPut = base([op('PUT', 'a', {}), op('PUT', 'b', {}), op('DELETE', 'a')]);
    expect(resumo(viaPut)).toEqual(['PUT cursos/b', 'DELETE cursos/a']);
    const viaPatch = base([op('PATCH', 'a', {}), op('DELETE', 'a')]);
    expect(resumo(viaPatch)).toEqual(['DELETE cursos/a']);
  });

  it('o item em envio nunca é alterado: a nova operação entra depois dele', () => {
    const fila = base([op('POST', 'a', { t: 1 })]);
    const emEnvio = fila[0].id;

    const comPut = compactar(fila, op('PUT', 'a', { t: 2 }), emEnvio);
    expect(resumo(comPut)).toEqual(['POST cursos/a', 'PUT cursos/a']);
    expect(comPut[0].corpo).toEqual({ t: 1 });

    const comDelete = compactar(fila, op('DELETE', 'a'), emEnvio);
    expect(resumo(comDelete)).toEqual(['POST cursos/a', 'DELETE cursos/a']);
  });

  it('não altera a lista recebida', () => {
    const fila = base([op('PUT', 'a', { t: 1 })]);
    const copia = JSON.parse(JSON.stringify(fila));
    compactar(fila, op('PATCH', 'a', { t: 2 }));
    expect(fila).toEqual(copia);
  });
});

describe('fila — persistência', () => {
  it('grava e lê a fila com o formato de item completo', async () => {
    await enfileirar([op('POST', 'a', { titulo: 'X' })]);
    const [item] = await lerFila();
    expect(item).toEqual({
      id: expect.stringMatching(/^op-/),
      metodo: 'POST',
      endpoint: 'cursos',
      registroId: 'a',
      corpo: { titulo: 'X' },
      criadoEm: expect.any(String),
      tentativas: 0,
      ultimoErro: null,
    });
  });

  it('duas chamadas simultâneas a enfileirar não perdem itens', async () => {
    await Promise.all([
      enfileirar([op('PUT', 'a', {})]),
      enfileirar([op('PUT', 'b', {})]),
      enfileirar([op('PUT', 'c', {})]),
    ]);
    expect(resumo(await lerFila())).toEqual(['PUT cursos/a', 'PUT cursos/b', 'PUT cursos/c']);
  });

  it('a versão aumenta a cada enfileiramento e ao limpar', async () => {
    const inicial = versaoFila();
    await enfileirar([op('PUT', 'a', {})]);
    expect(versaoFila()).toBe(inicial + 1);
    await enfileirar([]);
    expect(versaoFila()).toBe(inicial + 1);
    await limparFila();
    expect(versaoFila()).toBe(inicial + 2);
    expect(await lerFila()).toEqual([]);
  });

  it('registrarFalha conta a tentativa e mantém o item', async () => {
    const [item] = await enfileirar([op('PUT', 'a', {})]);
    await registrarFalha(item.id, new Error('HTTP 503'));
    const [depois] = await lerFila();
    expect(depois).toEqual(expect.objectContaining({ id: item.id, tentativas: 1, ultimoErro: 'HTTP 503' }));
  });

  it('moverParaFalhas tira o item da fila e o guarda nas falhas', async () => {
    const [item] = await enfileirar([op('POST', 'a', {}), op('PUT', 'b', {})]);
    await moverParaFalhas(item.id, new Error('HTTP 400: inválido'));
    expect(resumo(await lerFila())).toEqual(['PUT cursos/b']);
    const falhas = await lerFalhas();
    expect(falhas).toHaveLength(1);
    expect(falhas[0]).toEqual(expect.objectContaining({ registroId: 'a', ultimoErro: 'HTTP 400: inválido' }));

    await descartarFalhas();
    expect(await lerFalhas()).toEqual([]);
  });

  it('devolverFalhas recoloca as falhas antes das pendentes e combina o mesmo registro', async () => {
    const [post] = await enfileirar([op('POST', 'a', { t: 1 })]);
    await moverParaFalhas(post.id, new Error('HTTP 400'));
    // Depois da falha, o usuário editou o mesmo registro e outro registro
    await enfileirar([op('PUT', 'a', { t: 2 }), op('PUT', 'b', {})]);

    const versaoAntes = versaoFila();
    await devolverFalhas();

    const fila = await lerFila();
    expect(resumo(fila)).toEqual(['POST cursos/a', 'PUT cursos/b']);
    expect(fila[0].corpo).toEqual({ t: 2 });
    expect(fila[0].ultimoErro).toBeNull();
    expect(await lerFalhas()).toEqual([]);
    expect(versaoFila()).toBe(versaoAntes + 1);
  });

  it('enfileirar respeita o item marcado como em envio', async () => {
    const [item] = await enfileirar([op('PATCH', 'a', { x: 1 })]);
    marcarEmEnvio(item.id);
    await enfileirar([op('PATCH', 'a', { y: 2 })]);
    const fila = await lerFila();
    expect(fila).toHaveLength(2);
    expect(fila[0].corpo).toEqual({ x: 1 });
    expect(fila[1].corpo).toEqual({ y: 2 });
  });
});
