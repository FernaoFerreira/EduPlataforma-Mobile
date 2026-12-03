import React from 'react';
import { Text } from 'react-native';
import { render, act, screen, waitFor } from '@testing-library/react-native';
import App from '../../App';
import { DadosProvider, useDados } from '../context/DadosContext';
import { instalarServidorFalso } from './helpers/servidorFalso';
import { lerFila, lerFalhas } from '../services/fila';
import {
  categoriasIniciais,
  usuariosIniciais,
  cursosIniciais,
  modulosIniciais,
  aulasIniciais,
  matriculasIniciais,
  planosIniciais,
  assinaturasIniciais,
  pagamentosIniciais,
} from '../data/seed';

/**
 * Integração DadosContext + fila + sincronização, com o app montado como na
 * abertura real (sem dados injetados) e um JSON Server falso em memória.
 */

const SEED = {
  categorias: categoriasIniciais,
  usuarios: usuariosIniciais,
  cursos: cursosIniciais,
  modulos: modulosIniciais,
  aulas: aulasIniciais,
  matriculas: matriculasIniciais,
  planos: planosIniciais,
  assinaturas: assinaturasIniciais,
  pagamentos: pagamentosIniciais,
};

async function montar() {
  let referencia = null;
  function Consumidor() {
    referencia = useDados();
    return <Text>pronto</Text>;
  }
  const resultado = await render(
    <DadosProvider>
      <Consumidor />
    </DadosProvider>
  );
  await screen.findByText('pronto');
  return { obter: () => referencia, desmontar: resultado.unmount };
}

const esperarFila = (tamanho) => waitFor(async () => expect(await lerFila()).toHaveLength(tamanho));

describe('DadosContext + fila de sincronização', () => {
  let servidor;
  let avisos;

  beforeEach(() => {
    servidor = instalarServidorFalso(SEED);
    avisos = jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    avisos.mockRestore();
  });

  it('B1: edição offline sobrevive à próxima abertura — o PUT sai antes do download', async () => {
    servidor.ficarFora();
    const primeira = await montar();
    expect(primeira.obter().online).toBe(false);

    await act(async () => {
      primeira.obter().crudCursos.atualizar('cur-1', { titulo: 'Editado offline' });
    });
    await esperarFila(1);
    expect(primeira.obter().pendentes).toBe(1);
    await primeira.desmontar();

    servidor.voltar();
    const inicioSegunda = servidor.requisicoes.length;
    const segunda = await montar();

    const daSegunda = servidor.requisicoes.slice(inicioSegunda);
    expect(daSegunda.indexOf('PUT cursos/cur-1')).toBeGreaterThanOrEqual(0);
    expect(daSegunda.indexOf('PUT cursos/cur-1')).toBeLessThan(daSegunda.indexOf('GET cursos'));
    expect(segunda.obter().cursoPorId('cur-1').titulo).toBe('Editado offline');
    expect(segunda.obter().fonteInicial).toBe('backend');
    expect(segunda.obter().online).toBe(true);
    expect(segunda.obter().pendentes).toBe(0);
    expect(servidor.db.cursos.find((c) => c.id === 'cur-1').titulo).toBe('Editado offline');
  });

  it('criar e excluir offline não envia nenhuma requisição ao reconectar', async () => {
    servidor.ficarFora();
    const { obter } = await montar();

    let criado;
    await act(async () => {
      criado = obter().crudCategorias.criar({ nome: 'Temporária', descricao: '' });
    });
    await act(async () => {
      obter().crudCategorias.remover(criado.id);
    });
    await esperarFila(0);

    servidor.voltar();
    let resultado;
    await act(async () => {
      resultado = await obter().sincronizarComBackend();
    });

    expect(resultado.sucesso).toBe(true);
    expect(servidor.escritas()).toEqual([]);
    expect(obter().categoriaPorId(criado.id)).toBeUndefined();
  });

  it('removerCurso offline: ao reconectar, um DELETE por registro, sem duplicatas', async () => {
    servidor.ficarFora();
    const { obter } = await montar();

    const modulosDoCurso = modulosIniciais.filter((m) => m.cursoId === 'cur-1').map((m) => m.id);
    const esperadas = [
      ...aulasIniciais.filter((a) => modulosDoCurso.includes(a.moduloId)).map((a) => `DELETE aulas/${a.id}`),
      ...modulosDoCurso.map((id) => `DELETE modulos/${id}`),
      ...matriculasIniciais.filter((m) => m.cursoId === 'cur-1').map((m) => `DELETE matriculas/${m.id}`),
      'DELETE cursos/cur-1',
    ];

    await act(async () => {
      obter().removerCurso('cur-1');
    });
    await esperarFila(esperadas.length);

    servidor.voltar();
    await act(async () => {
      await obter().sincronizarComBackend();
    });

    expect(servidor.escritas()).toEqual(esperadas);
    expect(servidor.db.cursos.some((c) => c.id === 'cur-1')).toBe(false);
    expect(servidor.db.modulos.some((m) => m.cursoId === 'cur-1')).toBe(false);
    expect(obter().cursoPorId('cur-1')).toBeUndefined();
  });

  it('Sincronizar com pendências: envia, depois baixa, e zera as pendências', async () => {
    servidor.ficarFora();
    const { obter } = await montar();

    await act(async () => {
      obter().alternarAssinatura('ass-1');
      obter().registrarPagamento('pag-3');
    });
    await esperarFila(2);
    expect(obter().pendentes).toBe(2);

    servidor.voltar();
    const inicio = servidor.requisicoes.length;
    let resultado;
    await act(async () => {
      resultado = await obter().sincronizarComBackend();
    });

    expect(resultado).toEqual(expect.objectContaining({ sucesso: true, pendentes: 0 }));
    const feitas = servidor.requisicoes.slice(inicio);
    expect(feitas.slice(0, 2)).toEqual(['PATCH assinaturas/ass-1', 'PATCH pagamentos/pag-3']);
    expect(feitas.slice(2).every((r) => r.startsWith('GET'))).toBe(true);
    expect(obter().pendentes).toBe(0);
    expect(obter().online).toBe(true);
  });

  it('registrarPagamento de um pagamento já pago não enfileira nada', async () => {
    servidor.ficarFora();
    const { obter } = await montar();
    const pago = pagamentosIniciais.find((p) => p.status === 'Pago');

    await act(async () => {
      obter().registrarPagamento(pago.id);
    });

    expect(await lerFila()).toEqual([]);
    expect(obter().pagamentos.find((p) => p.id === pago.id)).toEqual(pago);
  });

  it('B2: PUT recusado com 400 aparece em falhas e no console, não é engolido', async () => {
    const { obter } = await montar();
    expect(obter().online).toBe(true);
    servidor.falharProxima({ metodo: 'PUT', status: 400, corpo: 'dados inválidos' });

    await act(async () => {
      obter().crudCursos.atualizar('cur-2', { titulo: 'Recusado' });
    });

    await waitFor(() => expect(obter().falhas).toBe(1));
    expect(avisos).toHaveBeenCalledWith(expect.stringContaining('PUT cursos/cur-2'), 'HTTP 400: dados inválidos');
    expect(obter().cursoPorId('cur-2').titulo).toBe('Recusado');
    expect(await lerFila()).toEqual([]);
  });
});

describe('DadosContext — falhas permanentes e reconexão (relógio simulado)', () => {
  let servidor;
  let avisos;

  beforeEach(() => {
    jest.useFakeTimers();
    servidor = instalarServidorFalso(SEED);
    avisos = jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.useRealTimers();
    avisos.mockRestore();
  });

  it('POST recusado com 400: após reconectar, o registro continua local e o download não roda', async () => {
    servidor.ficarFora();
    const { obter } = await montar();

    let criado;
    await act(async () => {
      criado = obter().crudCategorias.criar({ nome: 'Rejeitada', descricao: '' });
    });
    await esperarFila(1);

    servidor.voltar();
    servidor.falharProxima({ metodo: 'POST', status: 400, corpo: 'nome inválido' });
    const inicio = servidor.requisicoes.length;
    await act(async () => {
      await jest.advanceTimersByTimeAsync(30000);
    });

    await waitFor(() => expect(obter().falhas).toBe(1));
    await waitFor(() => expect(obter().sincronizando).toBe(false));
    expect(obter().online).toBe(true);
    expect(obter().categoriaPorId(criado.id)).toEqual(expect.objectContaining({ nome: 'Rejeitada' }));
    const feitas = servidor.requisicoes.slice(inicio);
    expect(feitas).toContain('POST categorias');
    expect(feitas).not.toContain('GET categorias');
    expect(await lerFalhas()).toHaveLength(1);

    // Tentar de novo devolve à fila; agora o servidor aceita.
    await act(async () => {
      await obter().tentarFalhasNovamente();
    });
    await waitFor(() => expect(servidor.db.categorias.some((c) => c.id === criado.id)).toBe(true));
    await waitFor(() => expect(obter().falhas).toBe(0));
    expect(obter().pendentes).toBe(0);
  });

  it('descartarFalhas limpa as recusas e libera o download', async () => {
    const { obter } = await montar();
    servidor.falharProxima({ metodo: 'PATCH', status: 422 });

    await act(async () => {
      obter().alternarAssinatura('ass-1');
    });
    await waitFor(() => expect(obter().falhas).toBe(1));

    let bloqueado;
    await act(async () => {
      bloqueado = await obter().sincronizarComBackend();
    });
    expect(bloqueado.sucesso).toBe(false);
    expect(bloqueado.erro).toMatch(/recusada/);

    await act(async () => {
      await obter().descartarFalhas();
    });
    expect(obter().falhas).toBe(0);

    let liberado;
    await act(async () => {
      liberado = await obter().sincronizarComBackend();
    });
    expect(liberado.sucesso).toBe(true);
    // O servidor nunca aceitou a alteração: o download traz o valor dele.
    expect(obter().assinaturas.find((a) => a.id === 'ass-1').ativa).toBe(
      assinaturasIniciais.find((a) => a.id === 'ass-1').ativa
    );
  });
});

describe('<App /> em StrictMode', () => {
  it('mantém um único monitoramento de 30 s ativo', async () => {
    instalarServidorFalso(SEED);
    const ativos = new Set();
    const setIntervalOriginal = global.setInterval;
    const clearIntervalOriginal = global.clearInterval;
    const espiaSet = jest.spyOn(global, 'setInterval').mockImplementation((fn, ms, ...args) => {
      const id = setIntervalOriginal(fn, ms, ...args);
      if (ms === 30000) ativos.add(id);
      return id;
    });
    const espiaClear = jest.spyOn(global, 'clearInterval').mockImplementation((id) => {
      ativos.delete(id);
      return clearIntervalOriginal(id);
    });

    try {
      const { unmount } = await render(
        <React.StrictMode>
          <App />
        </React.StrictMode>
      );
      expect(await screen.findByText('Visão geral da plataforma')).toBeTruthy();
      expect(ativos.size).toBe(1);

      await unmount();
      expect(ativos.size).toBe(0);
    } finally {
      espiaSet.mockRestore();
      espiaClear.mockRestore();
    }
  });
});
