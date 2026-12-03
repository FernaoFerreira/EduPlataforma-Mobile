import React, {
  createContext,
  useContext,
  useMemo,
  useState,
  useCallback,
  useEffect,
  useRef,
} from 'react';
import { View, Text, ActivityIndicator } from 'react-native';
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
import {
  CHAVES_STORAGE,
  carregarTodosOsDados,
  salvarColecao,
  salvarTodosOsDados,
  restaurarDadosIniciais,
} from '../services/storage';
import {
  carregarTodosDoBackend,
  verificarConexao,
  criar as apiCriar,
  atualizar as apiAtualizar,
  remover as apiRemover,
  atualizarParcial as apiPatch,
  ENDPOINTS,
} from '../services/api';
import {
  verificarExclusaoCategoria,
  verificarExclusaoUsuario,
  aplicarAlternanciaConclusao,
  aplicarEmissaoCertificado,
  calcularReceitas,
} from '../utils/regrasNegocio';
import { espaco } from '../theme';
import { hojeIso } from '../utils/financeiro';
import { useTema } from '../theme/useTema';

/**
 * Camada de acesso a dados da aplicação — Etapas 4, 5 e 8.
 *
 * Integra três camadas de dados com integridade referencial:
 *   1. Backend (JSON Server) — fonte de verdade quando online.
 *   2. AsyncStorage — cache local e fallback offline (Etapa 04).
 *   3. Seed (seed.js) — dados de demonstração para inicialização.
 */

const DadosContext = createContext(null);

let contador = 0;
const novoId = (prefixo) => `${prefixo}-${Date.now()}-${contador++}`;

const PREFIXO_ENDPOINT = {
  cat: ENDPOINTS.CATEGORIAS,
  usr: ENDPOINTS.USUARIOS,
  cur: ENDPOINTS.CURSOS,
  mod: ENDPOINTS.MODULOS,
  aul: ENDPOINTS.AULAS,
  mat: ENDPOINTS.MATRICULAS,
};

const NOMES_COLECOES = [
  'categorias',
  'usuarios',
  'cursos',
  'modulos',
  'aulas',
  'matriculas',
  'planos',
  'assinaturas',
  'pagamentos',
];

const chaveStorageDe = (nome) => CHAVES_STORAGE[nome.toUpperCase()];

function extrairColecoes(dados) {
  return NOMES_COLECOES.reduce((acc, nome) => ({ ...acc, [nome]: dados[nome] }), {});
}

export function DadosProvider({ children, dadosIniciais }) {
  const temDadosInjetados = Boolean(dadosIniciais);

  const [categorias, setCategorias] = useState(dadosIniciais?.categorias ?? categoriasIniciais);
  const [usuarios, setUsuarios] = useState(dadosIniciais?.usuarios ?? usuariosIniciais);
  const [cursos, setCursos] = useState(dadosIniciais?.cursos ?? cursosIniciais);
  const [modulos, setModulos] = useState(dadosIniciais?.modulos ?? modulosIniciais);
  const [aulas, setAulas] = useState(dadosIniciais?.aulas ?? aulasIniciais);
  const [matriculas, setMatriculas] = useState(dadosIniciais?.matriculas ?? matriculasIniciais);
  const [planos, setPlanos] = useState(dadosIniciais?.planos ?? planosIniciais);
  const [assinaturas, setAssinaturas] = useState(dadosIniciais?.assinaturas ?? assinaturasIniciais);
  const [pagamentos, setPagamentos] = useState(dadosIniciais?.pagamentos ?? pagamentosIniciais);

  const [carregando, setCarregando] = useState(!temDadosInjetados);
  const [online, setOnline] = useState(Boolean(dadosIniciais?.online));
  const [fonteInicial, setFonteInicial] = useState(dadosIniciais?.fonteInicial ?? 'local');
  // Tela de carregamento acompanha o tema (o provider fica dentro de PreferenciasProvider).
  const { cores, tipografia } = useTema();

  const onlineRef = useRef(Boolean(dadosIniciais?.online));

  // Espelho síncrono das coleções. As ações leem daqui (e não do estado do
  // último render) para que duas ações no mesmo evento vejam o resultado uma
  // da outra. Toda escrita passa por definirColecoes, que atualiza o ref e o
  // estado juntos.
  const colecoesRef = useRef(null);
  if (colecoesRef.current === null) {
    colecoesRef.current = {
      categorias, usuarios, cursos, modulos, aulas, matriculas, planos, assinaturas, pagamentos,
    };
  }

  const definirColecoes = useCallback((alteracoes) => {
    const setters = {
      categorias: setCategorias,
      usuarios: setUsuarios,
      cursos: setCursos,
      modulos: setModulos,
      aulas: setAulas,
      matriculas: setMatriculas,
      planos: setPlanos,
      assinaturas: setAssinaturas,
      pagamentos: setPagamentos,
    };
    colecoesRef.current = { ...colecoesRef.current, ...alteracoes };
    Object.entries(alteracoes).forEach(([nome, valor]) => setters[nome](valor));
  }, []);

  const definirColecao = useCallback(
    (nome, valor) => definirColecoes({ [nome]: valor }),
    [definirColecoes]
  );

  // ---- Carga inicial: tenta backend → fallback AsyncStorage ----
  useEffect(() => {
    if (temDadosInjetados) return undefined;

    let montado = true;

    async function inicializarDados() {
      try {
        const dadosBackend = await carregarTodosDoBackend();
        if (montado) {
          definirColecoes(extrairColecoes(dadosBackend));
          setOnline(true);
          onlineRef.current = true;
          setFonteInicial('backend');

          await salvarTodosOsDados(dadosBackend);
        }
      } catch (erroBackend) {
        console.warn('[DadosContext] Backend indisponível, carregando dados locais:', erroBackend.message);
        try {
          const dadosLocais = await carregarTodosOsDados();
          if (montado) {
            definirColecoes(extrairColecoes(dadosLocais));
            setOnline(false);
            onlineRef.current = false;
            setFonteInicial('local');
          }
        } catch (erroLocal) {
          console.error('[DadosContext] Erro ao carregar dados locais:', erroLocal);
          if (montado) {
            setOnline(false);
            onlineRef.current = false;
          }
        }
      } finally {
        if (montado) {
          setCarregando(false);
        }
      }
    }

    inicializarDados();
    return () => {
      montado = false;
    };
  }, [temDadosInjetados, definirColecoes]);

  // ---- Verificação periódica de conectividade (a cada 30s) ----
  useEffect(() => {
    if (temDadosInjetados) return undefined;

    const intervalo = setInterval(async () => {
      const conectado = await verificarConexao();
      setOnline(conectado);
      onlineRef.current = conectado;
    }, 30000);

    if (typeof intervalo?.unref === 'function') {
      intervalo.unref();
    }

    return () => clearInterval(intervalo);
  }, [temDadosInjetados]);

  // ---- CRUD genérico ----
  // Cada operação lê a coleção atual do ref, calcula o novo valor, publica-o
  // (definirColecao) e só então grava no AsyncStorage e chama a API. Nenhum
  // efeito colateral roda dentro de um updater de setState: o React pode
  // adiar, repetir (StrictMode) ou descartar essas funções.
  const criarRegistro = useCallback((nome, prefixo, dados) => {
    if (!dados || typeof dados !== 'object') {
      throw new Error('Dados inválidos para criação de registro.');
    }
    const registro = { ...dados, id: novoId(prefixo) };
    const novo = [...colecoesRef.current[nome], registro];
    definirColecao(nome, novo);
    salvarColecao(chaveStorageDe(nome), novo);

    const endpoint = PREFIXO_ENDPOINT[prefixo];
    if (endpoint && onlineRef.current) {
      apiCriar(endpoint, registro).catch((err) =>
        console.warn(`[API] Falha ao criar em ${endpoint}:`, err.message)
      );
    }
    return registro;
  }, [definirColecao]);

  const atualizarRegistro = useCallback((nome, prefixo, id, dados) => {
    if (!id || !dados || typeof dados !== 'object') return null;
    const atual = colecoesRef.current[nome];
    const existente = atual.find((item) => item.id === id);
    if (!existente) return null;

    const atualizado = { ...existente, ...dados, id: existente.id };
    const novo = atual.map((item) => (item.id === id ? atualizado : item));
    definirColecao(nome, novo);
    salvarColecao(chaveStorageDe(nome), novo);

    const endpoint = PREFIXO_ENDPOINT[prefixo];
    if (endpoint && onlineRef.current) {
      apiAtualizar(endpoint, id, atualizado).catch((err) =>
        console.warn(`[API] Falha ao atualizar em ${endpoint}/${id}:`, err.message)
      );
    }
    return atualizado;
  }, [definirColecao]);

  const removerRegistro = useCallback((nome, prefixo, id) => {
    if (!id) return;
    const novo = colecoesRef.current[nome].filter((item) => item.id !== id);
    definirColecao(nome, novo);
    salvarColecao(chaveStorageDe(nome), novo);

    const endpoint = PREFIXO_ENDPOINT[prefixo];
    if (endpoint && onlineRef.current) {
      apiRemover(endpoint, id).catch((err) =>
        console.warn(`[API] Falha ao remover ${endpoint}/${id}:`, err.message)
      );
    }
  }, [definirColecao]);

  const crudCategoriasBase = useMemo(() => ({
    criar: (dados) => criarRegistro('categorias', 'cat', dados),
    atualizar: (id, dados) => atualizarRegistro('categorias', 'cat', id, dados),
    remover: (id) => removerRegistro('categorias', 'cat', id),
  }), [criarRegistro, atualizarRegistro, removerRegistro]);
  const crudCursos = useMemo(() => ({
    criar: (dados) => criarRegistro('cursos', 'cur', dados),
    atualizar: (id, dados) => atualizarRegistro('cursos', 'cur', id, dados),
    remover: (id) => removerRegistro('cursos', 'cur', id),
  }), [criarRegistro, atualizarRegistro, removerRegistro]);
  const crudUsuariosBase = useMemo(() => ({
    criar: (dados) => criarRegistro('usuarios', 'usr', dados),
    atualizar: (id, dados) => atualizarRegistro('usuarios', 'usr', id, dados),
    remover: (id) => removerRegistro('usuarios', 'usr', id),
  }), [criarRegistro, atualizarRegistro, removerRegistro]);
  const crudModulos = useMemo(() => ({
    criar: (dados) => criarRegistro('modulos', 'mod', dados),
    atualizar: (id, dados) => atualizarRegistro('modulos', 'mod', id, dados),
    remover: (id) => removerRegistro('modulos', 'mod', id),
  }), [criarRegistro, atualizarRegistro, removerRegistro]);
  const crudAulas = useMemo(() => ({
    criar: (dados) => criarRegistro('aulas', 'aul', dados),
    atualizar: (id, dados) => atualizarRegistro('aulas', 'aul', id, dados),
    remover: (id) => removerRegistro('aulas', 'aul', id),
  }), [criarRegistro, atualizarRegistro, removerRegistro]);
  const crudMatriculas = useMemo(() => ({
    criar: (dados) => criarRegistro('matriculas', 'mat', dados),
    atualizar: (id, dados) => atualizarRegistro('matriculas', 'mat', id, dados),
    remover: (id) => removerRegistro('matriculas', 'mat', id),
  }), [criarRegistro, atualizarRegistro, removerRegistro]);

  // ---- Exclusões protegidas por integridade referencial ----
  const excluirCategoria = useCallback((id) => {
    const { categorias: atuais, cursos: cursosAtuais } = colecoesRef.current;
    const categoria = atuais.find((c) => c.id === id);
    const verificacao = verificarExclusaoCategoria(categoria, cursosAtuais);
    if (!verificacao.permitido) {
      return { ok: false, motivo: verificacao.motivo };
    }
    crudCategoriasBase.remover(id);
    return { ok: true, motivo: null };
  }, [crudCategoriasBase]);

  const excluirUsuario = useCallback((id) => {
    const atuais = colecoesRef.current;
    const usuario = atuais.usuarios.find((u) => u.id === id);
    const verificacao = verificarExclusaoUsuario(usuario, atuais);
    if (!verificacao.permitido) {
      return { ok: false, motivo: verificacao.motivo };
    }
    crudUsuariosBase.remover(id);
    return { ok: true, motivo: null };
  }, [crudUsuariosBase]);

  const crudCategorias = useMemo(() => ({
    ...crudCategoriasBase,
    remover: excluirCategoria,
  }), [crudCategoriasBase, excluirCategoria]);

  const crudUsuarios = useMemo(() => ({
    ...crudUsuariosBase,
    remover: excluirUsuario,
  }), [crudUsuariosBase, excluirUsuario]);

  // ---- Remoções em cascata com backend + persistência ----
  const removerCurso = useCallback((id) => {
    if (!id) return;
    const atual = colecoesRef.current;
    const modulosDoCurso = atual.modulos.filter((m) => m.cursoId === id).map((m) => m.id);
    const aulasRemovidas = atual.aulas.filter((a) => modulosDoCurso.includes(a.moduloId));
    const matriculasRemovidas = atual.matriculas.filter((mat) => mat.cursoId === id);

    const novo = {
      aulas: atual.aulas.filter((a) => !modulosDoCurso.includes(a.moduloId)),
      modulos: atual.modulos.filter((m) => m.cursoId !== id),
      matriculas: atual.matriculas.filter((mat) => mat.cursoId !== id),
      cursos: atual.cursos.filter((c) => c.id !== id),
    };
    definirColecoes(novo);
    Object.entries(novo).forEach(([nome, valor]) => salvarColecao(chaveStorageDe(nome), valor));

    if (onlineRef.current) {
      aulasRemovidas.forEach((a) => apiRemover(ENDPOINTS.AULAS, a.id).catch(() => {}));
      modulosDoCurso.forEach((mId) => apiRemover(ENDPOINTS.MODULOS, mId).catch(() => {}));
      matriculasRemovidas.forEach((mat) => apiRemover(ENDPOINTS.MATRICULAS, mat.id).catch(() => {}));
      apiRemover(ENDPOINTS.CURSOS, id).catch(() => {});
    }
  }, [definirColecoes]);

  const removerModulo = useCallback((id) => {
    if (!id) return;
    const atual = colecoesRef.current;
    const aulasRemovidas = atual.aulas.filter((a) => a.moduloId === id);

    const novo = {
      aulas: atual.aulas.filter((a) => a.moduloId !== id),
      modulos: atual.modulos.filter((m) => m.id !== id),
    };
    definirColecoes(novo);
    salvarColecao(CHAVES_STORAGE.AULAS, novo.aulas);
    salvarColecao(CHAVES_STORAGE.MODULOS, novo.modulos);

    if (onlineRef.current) {
      aulasRemovidas.forEach((a) => apiRemover(ENDPOINTS.AULAS, a.id).catch(() => {}));
      apiRemover(ENDPOINTS.MODULOS, id).catch(() => {});
    }
  }, [definirColecoes]);

  // ---- Regras de negócio com backend ----
  const alternarConclusao = useCallback((matriculaId) => {
    if (!matriculaId) return;
    const novo = aplicarAlternanciaConclusao(colecoesRef.current.matriculas, matriculaId);
    definirColecao('matriculas', novo);
    salvarColecao(CHAVES_STORAGE.MATRICULAS, novo);

    const matricula = novo.find((m) => m.id === matriculaId);
    if (onlineRef.current && matricula) {
      apiPatch(ENDPOINTS.MATRICULAS, matriculaId, {
        concluida: matricula.concluida,
        certificadoEmitido: matricula.certificadoEmitido,
        dataEmissao: matricula.dataEmissao ?? null,
      }).catch(() => {});
    }
  }, [definirColecao]);

  const emitirCertificado = useCallback((matriculaId) => {
    const resultado = aplicarEmissaoCertificado(colecoesRef.current.matriculas, matriculaId, hojeIso());
    if (!resultado.emitido) {
      return { ok: false, motivo: resultado.motivo };
    }
    definirColecao('matriculas', resultado.matriculas);
    salvarColecao(CHAVES_STORAGE.MATRICULAS, resultado.matriculas);

    // Certificado já emitido mantém a data original.
    const emitida = resultado.matriculas.find((m) => m.id === matriculaId);
    if (onlineRef.current) {
      apiPatch(ENDPOINTS.MATRICULAS, matriculaId, {
        certificadoEmitido: true,
        dataEmissao: emitida?.dataEmissao ?? null,
      }).catch(() => {});
    }
    return { ok: true, motivo: null };
  }, [definirColecao]);

  const alternarAssinatura = useCallback((assinaturaId) => {
    if (!assinaturaId) return;
    const novo = colecoesRef.current.assinaturas.map((a) =>
      a.id === assinaturaId ? { ...a, ativa: !a.ativa } : a
    );
    definirColecao('assinaturas', novo);
    salvarColecao(CHAVES_STORAGE.ASSINATURAS, novo);

    const assinatura = novo.find((a) => a.id === assinaturaId);
    if (onlineRef.current && assinatura) {
      apiPatch(ENDPOINTS.ASSINATURAS, assinaturaId, { ativa: assinatura.ativa }).catch(() => {});
    }
  }, [definirColecao]);

  const registrarPagamento = useCallback((pagamentoId) => {
    if (!pagamentoId) return;
    // Grava a data do recebimento: é ela que posiciona a receita no
    // tempo no dashboard financeiro (o campo `data` é o vencimento).
    const alteracao = { status: 'Pago', dataPagamento: hojeIso() };
    const novo = colecoesRef.current.pagamentos.map((p) =>
      p.id === pagamentoId && p.status !== 'Pago' ? { ...p, ...alteracao } : p
    );
    definirColecao('pagamentos', novo);
    salvarColecao(CHAVES_STORAGE.PAGAMENTOS, novo);

    if (onlineRef.current) {
      apiPatch(ENDPOINTS.PAGAMENTOS, pagamentoId, alteracao).catch(() => {});
    }
  }, [definirColecao]);

  // ---- Sincronização manual com o backend ----
  const sincronizarComBackend = useCallback(async () => {
    try {
      const dados = await carregarTodosDoBackend();
      definirColecoes(extrairColecoes(dados));
      setOnline(true);
      onlineRef.current = true;
      await salvarTodosOsDados(dados);
      return { sucesso: true };
    } catch (erro) {
      console.warn('[DadosContext] Falha ao sincronizar:', erro.message);
      setOnline(false);
      onlineRef.current = false;
      return { sucesso: false, erro: erro.message };
    }
  }, [definirColecoes]);

  // ---- Restauração dos dados iniciais de demonstração ----
  const restaurarPadroes = useCallback(async () => {
    const padroes = await restaurarDadosIniciais();
    definirColecoes(extrairColecoes(padroes));
    return padroes;
  }, [definirColecoes]);

  // ---- Consultas derivadas ----
  const receitas = useMemo(() => calcularReceitas(pagamentos), [pagamentos]);

  const consultas = useMemo(
    () => ({
      categoriaPorId: (id) => categorias.find((c) => c.id === id),
      cursoPorId: (id) => cursos.find((c) => c.id === id),
      usuarioPorId: (id) => usuarios.find((u) => u.id === id),
      professores: () => usuarios.filter((u) => u.perfil === 'Professor'),
      alunos: () => usuarios.filter((u) => u.perfil === 'Aluno'),
      cursosDaCategoria: (categoriaId) =>
        cursos.filter((c) => c.categoriaId === categoriaId),
      modulosDoCurso: (cursoId) =>
        modulos
          .filter((m) => m.cursoId === cursoId)
          .sort((a, b) => a.ordem - b.ordem),
      aulasDoModulo: (moduloId) =>
        aulas
          .filter((a) => a.moduloId === moduloId)
          .sort((a, b) => a.ordem - b.ordem),
      matriculasDoCurso: (cursoId) =>
        matriculas.filter((m) => m.cursoId === cursoId),
      receitaConfirmada: () => receitas.confirmada,
      receitaPendente: () => receitas.pendente,
    }),
    [categorias, cursos, usuarios, modulos, aulas, matriculas, receitas]
  );

  const valor = useMemo(
    () => ({
      categorias,
      cursos,
      usuarios,
      modulos,
      aulas,
      matriculas,
      planos,
      assinaturas,
      pagamentos,
      carregando,
      online,
      fonteInicial,
      crudCategorias,
      crudCursos,
      crudUsuarios,
      crudModulos,
      crudAulas,
      crudMatriculas,
      excluirCategoria,
      excluirUsuario,
      removerCurso,
      removerModulo,
      alternarConclusao,
      emitirCertificado,
      alternarAssinatura,
      registrarPagamento,
      sincronizarComBackend,
      restaurarPadroes,
      ...consultas,
    }),
    [
      categorias,
      cursos,
      usuarios,
      modulos,
      aulas,
      matriculas,
      planos,
      assinaturas,
      pagamentos,
      carregando,
      online,
      fonteInicial,
      crudCategorias,
      crudCursos,
      crudUsuarios,
      crudModulos,
      crudAulas,
      crudMatriculas,
      excluirCategoria,
      excluirUsuario,
      removerCurso,
      removerModulo,
      alternarConclusao,
      emitirCertificado,
      alternarAssinatura,
      registrarPagamento,
      sincronizarComBackend,
      restaurarPadroes,
      consultas,
    ]
  );

  if (carregando) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: 'center',
          alignItems: 'center',
          backgroundColor: cores.fundo,
          padding: espaco.lg,
        }}
        accessibilityRole="progressbar"
        accessibilityLabel="Carregando dados da aplicação"
      >
        <ActivityIndicator size="large" color={cores.primaria} />
        <Text
          style={{
            ...tipografia.apoio,
            marginTop: espaco.md,
            color: cores.textoSecundario,
          }}
        >
          Conectando ao servidor...
        </Text>
      </View>
    );
  }

  return <DadosContext.Provider value={valor}>{children}</DadosContext.Provider>;
}

export function useDados() {
  const ctx = useContext(DadosContext);
  if (!ctx) throw new Error('useDados precisa estar dentro de <DadosProvider>.');
  return ctx;
}
