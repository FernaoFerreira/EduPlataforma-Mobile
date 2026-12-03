import React from 'react';
import { Text } from 'react-native';
import { render, act, fireEvent, screen } from '@testing-library/react-native';
import App from '../../App';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DadosProvider, useDados } from '../context/DadosContext';
import { PreferenciasProvider, usePreferencias } from '../context/PreferenciasContext';
import { CHAVES_STORAGE } from '../services/storage';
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
 * Efeitos colaterais (AsyncStorage e API) não podem ficar dentro dos updaters
 * de setState: o React pode adiar, repetir ou descartar essas funções.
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

// Simula o JSON Server: GET de coleção devolve o seed; demais métodos ecoam o corpo.
function instalarFetch() {
  const fetchMock = jest.fn(async (url, opcoes = {}) => {
    const metodo = opcoes.method || 'GET';
    const caminho = String(url).split('/').slice(3).join('/');
    const corpo = metodo === 'GET' ? SEED[caminho] ?? {} : opcoes.body ? JSON.parse(opcoes.body) : {};
    return { ok: true, status: 200, text: async () => JSON.stringify(corpo) };
  });
  global.fetch = fetchMock;
  return fetchMock;
}

// Lista "MÉTODO recurso/id" das requisições que alteram dados.
function requisicoesDeEscrita(fetchMock) {
  return fetchMock.mock.calls
    .filter(([, opcoes]) => opcoes?.method && opcoes.method !== 'GET')
    .map(([url, opcoes]) => `${opcoes.method} ${String(url).split('/').slice(3).join('/')}`);
}

async function capturarContexto(dadosIniciais) {
  let referencia = null;
  function Consumidor() {
    referencia = useDados();
    return <Text>ok</Text>;
  }
  await render(
    <DadosProvider dadosIniciais={dadosIniciais}>
      <Consumidor />
    </DadosProvider>
  );
  return () => referencia;
}

describe('DadosContext — efeitos fora dos updaters de estado', () => {
  const fetchOriginal = global.fetch;
  let fetchMock;

  beforeEach(() => {
    fetchMock = instalarFetch();
  });

  afterEach(() => {
    global.fetch = fetchOriginal;
  });

  it('duas chamadas a crudCursos.atualizar no mesmo act() enviam dois PUT e retornam os registros', async () => {
    const obter = await capturarContexto({ online: true });

    let primeiro;
    let segundo;
    await act(async () => {
      primeiro = obter().crudCursos.atualizar('cur-1', { titulo: 'Primeiro título' });
      segundo = obter().crudCursos.atualizar('cur-2', { titulo: 'Segundo título' });
    });

    expect(primeiro).toEqual(expect.objectContaining({ id: 'cur-1', titulo: 'Primeiro título' }));
    expect(segundo).toEqual(expect.objectContaining({ id: 'cur-2', titulo: 'Segundo título' }));
    expect(requisicoesDeEscrita(fetchMock)).toEqual(['PUT cursos/cur-1', 'PUT cursos/cur-2']);
    expect(obter().cursoPorId('cur-1').titulo).toBe('Primeiro título');
    expect(obter().cursoPorId('cur-2').titulo).toBe('Segundo título');
  });

  it('duas atualizações seguidas do mesmo registro acumulam as alterações', async () => {
    const obter = await capturarContexto({ online: true });

    let final;
    await act(async () => {
      obter().crudCursos.atualizar('cur-1', { titulo: 'Novo título' });
      final = obter().crudCursos.atualizar('cur-1', { preco: 10 });
    });

    expect(final).toEqual(expect.objectContaining({ titulo: 'Novo título', preco: 10 }));
    expect(obter().cursoPorId('cur-1')).toEqual(expect.objectContaining({ titulo: 'Novo título', preco: 10 }));
  });

  it('removerCurso remove módulos, aulas e matrículas do curso com um DELETE por registro', async () => {
    const obter = await capturarContexto({ online: true });

    const modulosDoCurso = modulosIniciais.filter((m) => m.cursoId === 'cur-1').map((m) => m.id);
    const aulasDoCurso = aulasIniciais.filter((a) => modulosDoCurso.includes(a.moduloId)).map((a) => a.id);
    const matriculasDoCurso = matriculasIniciais.filter((m) => m.cursoId === 'cur-1').map((m) => m.id);
    expect(modulosDoCurso.length).toBeGreaterThan(0);
    expect(aulasDoCurso.length).toBeGreaterThan(0);
    expect(matriculasDoCurso.length).toBeGreaterThan(0);

    await act(async () => {
      obter().removerCurso('cur-1');
    });

    const esperadas = [
      ...aulasDoCurso.map((id) => `DELETE aulas/${id}`),
      ...modulosDoCurso.map((id) => `DELETE modulos/${id}`),
      ...matriculasDoCurso.map((id) => `DELETE matriculas/${id}`),
      'DELETE cursos/cur-1',
    ];
    const enviadas = requisicoesDeEscrita(fetchMock);
    expect(new Set(enviadas).size).toBe(enviadas.length);
    expect([...enviadas].sort()).toEqual([...esperadas].sort());

    const estado = obter();
    expect(estado.cursoPorId('cur-1')).toBeUndefined();
    expect(estado.modulos.some((m) => m.cursoId === 'cur-1')).toBe(false);
    expect(estado.aulas.some((a) => aulasDoCurso.includes(a.id))).toBe(false);
    expect(estado.matriculas.some((m) => m.cursoId === 'cur-1')).toBe(false);
  });

  it('com <App /> em React.StrictMode, uma ação envia uma única requisição', async () => {
    await render(
      <React.StrictMode>
        <App />
      </React.StrictMode>
    );
    expect(await screen.findByText('Visão geral da plataforma')).toBeTruthy();
    expect(await screen.findByText('Online')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Financeiro, aba'));
    const [registrar] = screen.getAllByLabelText(/Registrar pagamento de/);
    await fireEvent.press(registrar);
    expect(screen.getByText('Pagamento registrado.')).toBeTruthy();

    const enviadas = requisicoesDeEscrita(fetchMock);
    expect(enviadas).toHaveLength(1);
    expect(enviadas[0]).toMatch(/^PATCH pagamentos\//);
  });
});

describe('PreferenciasContext — gravação fora do updater', () => {
  it('duas alterações no mesmo act() se acumulam e cada uma grava uma vez, mesmo em StrictMode', async () => {
    let prefs = null;
    function Consumidor() {
      prefs = usePreferencias();
      return null;
    }
    await render(
      <React.StrictMode>
        <PreferenciasProvider>
          <Consumidor />
        </PreferenciasProvider>
      </React.StrictMode>
    );

    // setItem do mock já é um jest.fn: lê as chamadas a partir deste ponto.
    const inicio = AsyncStorage.setItem.mock.calls.length;
    await act(async () => {
      prefs.definirTema('escuro');
      prefs.definirHaptics(false);
    });

    const gravacoes = AsyncStorage.setItem.mock.calls.slice(inicio).filter(([chave]) => chave === CHAVES_STORAGE.PREFERENCIAS);
    expect(gravacoes).toHaveLength(2);
    const ultima = JSON.parse(gravacoes[1][1]);
    expect(ultima).toEqual(expect.objectContaining({ tema: 'escuro', hapticsHabilitado: false }));
    expect(prefs.modoTema).toBe('escuro');
    expect(prefs.hapticsHabilitado).toBe(false);
  });
});
