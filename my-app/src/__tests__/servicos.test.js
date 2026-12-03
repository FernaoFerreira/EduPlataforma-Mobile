import React from 'react';
import { Text } from 'react-native';
import { render, fireEvent, act, waitFor } from '@testing-library/react-native';
import {
  validarUrlSegura,
  configurarUrlBase,
  obterUrlBase,
  listar,
  obterPorId,
  criar,
  atualizar,
  atualizarParcial,
  remover,
  carregarTodosDoBackend,
  verificarConexao,
  ENDPOINTS,
} from '../services/api';
import {
  configurarUrlBaseLivros,
  obterUrlBaseLivros,
  formatarLivro,
  buscarLivrosPorTermo,
} from '../services/livrosApi';
import {
  CHAVES_STORAGE,
  setStorageBackend,
  validarChaveNaoSensivel,
  obterItem,
  salvarItem,
  removerItem,
  carregarTodosOsDados,
  restaurarDadosIniciais,
  limparArmazenamento,
  carregarPreferencias,
  salvarPreferencias,
  salvarDocumentoLocal,
  listarDocumentosLocais,
  obterStatusArmazenamento,
} from '../services/storage';
import {
  setDispositivoBackend,
  resetDispositivoBackend,
  vibrarDispositivo,
  verificarPermissao,
  solicitarPermissao,
  compartilharTexto,
  compartilharCertificado,
  compartilharCurso,
  exportarCertificadoLocal,
  listarCertificadosExportados,
} from '../services/dispositivo';
import { PreferenciasProvider, usePreferencias } from '../context/PreferenciasContext';
import { DadosProvider, useDados } from '../context/DadosContext';

function criarStorageMemoria() {
  const mapa = new Map();
  return {
    getItem: async (k) => (mapa.has(k) ? mapa.get(k) : null),
    setItem: async (k, v) => {
      mapa.set(k, String(v));
    },
    removeItem: async (k) => {
      mapa.delete(k);
    },
  };
}

describe('Serviços e Segurança (Etapas 4, 5, 6, 7 e 8)', () => {
  afterEach(() => {
    configurarUrlBase('http://localhost:3000');
    configurarUrlBaseLivros('https://openlibrary.org');
    resetDispositivoBackend();
  });

  describe('api.js — Comunicação segura, sanitização e CRUD HTTP', () => {
    it('exige HTTPS para servidores remotos e permite HTTP apenas em loopback local', () => {
      expect(validarUrlSegura('https://api.eduplataforma.app/v1/')).toBe(
        'https://api.eduplataforma.app/v1'
      );
      expect(validarUrlSegura('http://localhost:3000/')).toBe('http://localhost:3000');
      expect(validarUrlSegura('http://10.0.2.2:3000')).toBe('http://10.0.2.2:3000');
      expect(validarUrlSegura('http://127.0.0.1:3000')).toBe('http://127.0.0.1:3000');

      expect(() => validarUrlSegura('http://servidor-remoto.com')).toThrow(/HTTP insegura bloqueada/);
      expect(() => validarUrlSegura('')).toThrow(/inválida/);
      expect(() => validarUrlSegura('nao-e-url')).toThrow(/malformada/);

      configurarUrlBase('https://api.exemplo.com');
      expect(obterUrlBase()).toBe('https://api.exemplo.com');
      expect(() => configurarUrlBase('http://api.exemplo.com')).toThrow(/HTTPS/);
    });

    it('bloqueia path traversal em endpoints/ids e executa operações REST', async () => {
      expect(() => listar('../segredo')).toThrow(/inválido/);
      expect(() => obterPorId('cursos', '../etc')).toThrow(/inválido/);

      global.fetch = jest.fn(async (url, opcoes) => ({
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ url, metodo: opcoes?.method || 'GET' }),
      }));

      const resGet = await obterPorId(ENDPOINTS.CURSOS, 'cur-1');
      expect(resGet.metodo).toBe('GET');

      const resPost = await criar(ENDPOINTS.CURSOS, { titulo: 'Novo' });
      expect(resPost.metodo).toBe('POST');

      const resPut = await atualizar(ENDPOINTS.CURSOS, 'cur-1', { titulo: 'Editado' });
      expect(resPut.metodo).toBe('PUT');

      const resPatch = await atualizarParcial(ENDPOINTS.CURSOS, 'cur-1', { publicado: true });
      expect(resPatch.metodo).toBe('PATCH');

      const resDel = await remover(ENDPOINTS.CURSOS, 'cur-1');
      expect(resDel.metodo).toBe('DELETE');

      expect(await verificarConexao()).toBe(true);

      global.fetch = jest.fn(async () => ({
        ok: false,
        status: 500,
        statusText: 'Internal Server Error',
        text: async () => 'Falha interna',
      }));
      await expect(listar(ENDPOINTS.CURSOS)).rejects.toThrow('HTTP 500: Falha interna');
      expect(await verificarConexao()).toBe(false);
    });

    it('indica a causa do erro: status HTTP quando o servidor responde, rede quando não responde', async () => {
      global.fetch = jest.fn(async () => ({ ok: false, status: 404, statusText: 'Not Found', text: async () => '' }));
      const erroHttp = await remover(ENDPOINTS.CURSOS, 'cur-x').catch((e) => e);
      expect(erroHttp).toEqual(expect.objectContaining({ status: 404, message: 'HTTP 404: Not Found' }));
      expect(erroHttp.rede).toBeUndefined();

      global.fetch = jest.fn(async () => {
        throw new TypeError('Network request failed');
      });
      const erroRede = await remover(ENDPOINTS.CURSOS, 'cur-x').catch((e) => e);
      expect(erroRede).toEqual(expect.objectContaining({ rede: true, message: 'Network request failed' }));
      expect(erroRede.status).toBeUndefined();

      global.fetch = jest.fn(async () => {
        const abort = new Error('aborted');
        abort.name = 'AbortError';
        throw abort;
      });
      const erroTempo = await listar(ENDPOINTS.CURSOS).catch((e) => e);
      expect(erroTempo).toEqual(expect.objectContaining({ rede: true, message: 'Tempo de conexão com o servidor esgotado.' }));
    });

    it('carregarTodosDoBackend agrega as 9 coleções simultaneamente', async () => {
      global.fetch = jest.fn(async () => ({
        ok: true,
        status: 200,
        text: async () => '[]',
      }));
      const todos = await carregarTodosDoBackend();
      expect(Object.keys(todos)).toHaveLength(9);
      expect(Array.isArray(todos.cursos)).toBe(true);
    });
  });

  describe('livrosApi.js — Open Library sobre HTTPS', () => {
    it('bloqueia URL base HTTP remota e normaliza dados de livros', () => {
      expect(obterUrlBaseLivros()).toBe('https://openlibrary.org');
      expect(() => configurarUrlBaseLivros('http://openlibrary.org')).toThrow(/HTTPS/);

      const completo = formatarLivro({
        key: '/works/OL1W',
        title: 'Clean Code',
        author_name: ['Robert C. Martin'],
        first_publish_year: 2008,
        edition_count: 12,
        isbn: ['9780132350884'],
        cover_i: 12345,
      });
      expect(completo.capaUrl).toBe('https://covers.openlibrary.org/b/id/12345-M.jpg');
      expect(completo.linkUrl).toBe('https://openlibrary.org/works/OL1W');

      const minimo = formatarLivro({});
      expect(minimo.titulo).toBe('Título não informado');
      expect(minimo.autoresTexto).toBe('Autor não informado');
    });

    it('consulta livros tratando busca vazia, sucesso e erro HTTP', async () => {
      expect(await buscarLivrosPorTermo('   ')).toEqual({ total: 0, termo: '', livros: [] });

      global.fetch = jest.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          numFound: 1,
          docs: [{ key: '/works/OL2W', title: 'React Native in Action', author_name: ['Nader Dabit'] }],
        }),
      }));
      const sucesso = await buscarLivrosPorTermo('React Native', 3);
      expect(sucesso.total).toBe(1);
      expect(sucesso.livros[0].titulo).toBe('React Native in Action');

      global.fetch = jest.fn(async () => ({ ok: false, status: 503 }));
      await expect(buscarLivrosPorTermo('SQL')).rejects.toThrow(/HTTP 503/);
    });
  });

  describe('storage.js — Persistência local e bloqueio de credenciais em AsyncStorage', () => {
    beforeEach(() => {
      setStorageBackend(criarStorageMemoria());
    });

    it('bloqueia gravação de chaves de token/senha/segredo em AsyncStorage', async () => {
      expect(() => validarChaveNaoSensivel('')).toThrow(/inválida/);
      expect(() => validarChaveNaoSensivel('@app:auth_token')).toThrow(/expo-secure-store/);
      await expect(salvarItem('user_password', '123')).rejects.toThrow(/expo-secure-store/);
    });

    it('inicializa seed, persiste alterações, preferências, documentos e restaura padrões', async () => {
      const inicial = await carregarTodosOsDados();
      expect(inicial.cursos.length).toBeGreaterThan(0);

      await salvarItem('@eduplataforma:teste', { ok: true });
      expect(await obterItem('@eduplataforma:teste')).toEqual({ ok: true });
      await removerItem('@eduplataforma:teste');
      expect(await obterItem('@eduplataforma:teste')).toBeNull();

      const prefs = await salvarPreferencias({ tema: 'escuro', alunoAtivoId: 'usr-3' });
      expect(prefs.tema).toBe('escuro');
      expect((await carregarPreferencias()).alunoAtivoId).toBe('usr-3');

      await salvarDocumentoLocal({ id: 'CERT-1' });
      expect(await listarDocumentosLocais()).toEqual([{ id: 'CERT-1' }]);

      const status = await obterStatusArmazenamento();
      expect(status.inicializado).toBe(true);
      expect(status.totais.categorias).toBe(inicial.categorias.length);

      await limparArmazenamento();
      expect(await obterItem(CHAVES_STORAGE.INICIALIZADO)).toBeNull();

      const restaurado = await restaurarDadosIniciais();
      expect(restaurado.cursos.length).toBe(inicial.cursos.length);
    });
  });

  describe('dispositivo.js e contextos assíncronos (PreferenciasContext e DadosContext)', () => {
    beforeEach(() => {
      setStorageBackend(criarStorageMemoria());
    });

    it('gerencia vibração, permissões, compartilhamento e exportação de certificado', async () => {
      let vibrou = 0;
      setDispositivoBackend({
        vibrar: (ms) => {
          vibrou = ms;
          return true;
        },
        verificarPermissao: async () => ({ status: 'granted', concedida: true, mensagem: 'OK' }),
        solicitarPermissao: jest.fn(async () => ({ status: 'denied', concedida: false, mensagem: 'Negado' })),
        compartilhar: async ({ titulo }) => ({
          sucesso: true,
          acao: 'compartilhado',
          mensagem: `Compartilhado: ${titulo}`,
        }),
      });

      expect(vibrarDispositivo(120)).toBe(true);
      expect(vibrou).toBe(120);
      expect((await verificarPermissao('armazenamento')).concedida).toBe(true);
      expect((await solicitarPermissao('notificacoes')).concedida).toBe(false);

      expect((await compartilharTexto({})).sucesso).toBe(false);

      const resCurso = await compartilharCurso({
        curso: { id: 'cur-1', titulo: 'RN', preco: 99.9, cargaHoraria: 20 },
        professor: { nome: 'Ana' },
        categoria: { nome: 'Dev' },
      });
      expect(resCurso.sucesso).toBe(true);

      const resCert = await compartilharCertificado({
        aluno: { nome: 'Carla' },
        curso: { titulo: 'RN', cargaHoraria: 40 },
        matricula: { id: 'mat-1', data: '2026-03-02' },
        professor: { nome: 'Ana' },
      });
      expect(resCert.sucesso).toBe(true);

      const backend = { solicitarPermissao: jest.fn() };
      setDispositivoBackend({ ...backend, vibrar: () => true });
      const exp = await exportarCertificadoLocal({
        matricula: { id: 'mat-100', data: '2026-03-02' },
        aluno: { nome: 'Carla' },
        curso: { titulo: 'RN', cargaHoraria: 40 },
        professor: { nome: 'Ana' },
      });
      expect(exp.sucesso).toBe(true);
      expect(exp.mensagem).toMatch(/^Cópia do certificado CERT-mat-100-\d+ registrada no app com sucesso!$/);
      expect((await listarCertificadosExportados()).length).toBe(1);
      expect(backend.solicitarPermissao).not.toHaveBeenCalled();
    });

    it('PreferenciasProvider alterna tema, bibliografia, aluno ativo e redefine padrões', async () => {
      function PainelPrefs() {
        const p = usePreferencias();
        return (
          <>
            <Text>{`tema:${p.tema}`}</Text>
            <Text>{`bib:${p.exibirBibliografia}`}</Text>
            <Text onPress={p.alternarTema}>TrocarTema</Text>
            <Text onPress={() => p.definirTema('escuro')}>ForcarEscuro</Text>
            <Text onPress={p.alternarBibliografia}>TrocarBib</Text>
            <Text onPress={() => p.definirAlunoAtivo('usr-3')}>DefinirAluno</Text>
            <Text onPress={p.alternarNotificacoes}>TrocarNotif</Text>
            <Text onPress={p.redefinirPreferencias}>Resetar</Text>
          </>
        );
      }

      const { getByText } = await render(
        <PreferenciasProvider>
          <PainelPrefs />
        </PreferenciasProvider>
      );

      await waitFor(() => expect(getByText('tema:claro')).toBeTruthy());
      await fireEvent.press(getByText('TrocarTema'));
      expect(getByText('tema:escuro')).toBeTruthy();

      await fireEvent.press(getByText('TrocarBib'));
      expect(getByText('bib:false')).toBeTruthy();

      await fireEvent.press(getByText('DefinirAluno'));
      await fireEvent.press(getByText('TrocarNotif'));
      await act(async () => {
        await fireEvent.press(getByText('Resetar'));
      });
      expect(getByText('tema:claro')).toBeTruthy();
    });

    it('DadosProvider inicializa offline via AsyncStorage e permite sincronizar com backend', async () => {
      function ConsumidorAssincrono() {
        const d = useDados();
        return (
          <>
            <Text>{`fonte:${d.fonteInicial}-online:${d.online}-cursos:${d.cursos.length}`}</Text>
            <Text onPress={() => d.sincronizarComBackend()}>Sincronizar</Text>
            <Text onPress={() => d.restaurarPadroes()}>Restaurar</Text>
          </>
        );
      }

      const { getByText } = await render(
        <DadosProvider>
          <ConsumidorAssincrono />
        </DadosProvider>
      );

      await waitFor(() => expect(getByText(/fonte:local-online:false/)).toBeTruthy());

      // Agora simula servidor online retornando listas válidas
      global.fetch = jest.fn(async () => ({
        ok: true,
        status: 200,
        text: async () => '[]',
      }));

      await act(async () => {
        await fireEvent.press(getByText('Sincronizar'));
      });
      await waitFor(() => expect(getByText('fonte:local-online:true-cursos:0')).toBeTruthy());

      await act(async () => {
        await fireEvent.press(getByText('Restaurar'));
      });
      await waitFor(() => expect(getByText('fonte:local-online:true-cursos:3')).toBeTruthy());
    });
  });
});
