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

function criarFabricaCrud(setter, prefixo, chaveStorage, estaOnline) {
  return {
    criar: (dados) => {
      if (!dados || typeof dados !== 'object') {
        throw new Error('Dados inválidos para criação de registro.');
      }
      const id = novoId(prefixo);
      const registro = { ...dados, id };
      setter((atual) => {
        const novo = [...atual, registro];
        salvarColecao(chaveStorage, novo);
        return novo;
      });

      const endpoint = PREFIXO_ENDPOINT[prefixo];
      if (endpoint && estaOnline) {
        apiCriar(endpoint, registro).catch((err) =>
          console.warn(`[API] Falha ao criar em ${endpoint}:`, err.message)
        );
      }

      return registro;
    },
    atualizar: (id, dados) => {
      if (!id || !dados || typeof dados !== 'object') return null;
      let atualizado = null;
      setter((atual) => {
        const novo = atual.map((item) => {
          if (item.id === id) {
            atualizado = { ...item, ...dados, id: item.id };
            return atualizado;
          }
          return item;
        });
        salvarColecao(chaveStorage, novo);
        return novo;
      });

      const endpoint = PREFIXO_ENDPOINT[prefixo];
      if (endpoint && estaOnline && atualizado) {
        apiAtualizar(endpoint, id, atualizado).catch((err) =>
          console.warn(`[API] Falha ao atualizar em ${endpoint}/${id}:`, err.message)
        );
      }

      return atualizado;
    },
    remover: (id) => {
      if (!id) return;
      setter((atual) => {
        const novo = atual.filter((item) => item.id !== id);
        salvarColecao(chaveStorage, novo);
        return novo;
      });

      const endpoint = PREFIXO_ENDPOINT[prefixo];
      if (endpoint && estaOnline) {
        apiRemover(endpoint, id).catch((err) =>
          console.warn(`[API] Falha ao remover ${endpoint}/${id}:`, err.message)
        );
      }
    },
  };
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

  // ---- Carga inicial: tenta backend → fallback AsyncStorage ----
  useEffect(() => {
    if (temDadosInjetados) return undefined;

    let montado = true;

    async function inicializarDados() {
      try {
        const dadosBackend = await carregarTodosDoBackend();
        if (montado) {
          setCategorias(dadosBackend.categorias);
          setUsuarios(dadosBackend.usuarios);
          setCursos(dadosBackend.cursos);
          setModulos(dadosBackend.modulos);
          setAulas(dadosBackend.aulas);
          setMatriculas(dadosBackend.matriculas);
          setPlanos(dadosBackend.planos);
          setAssinaturas(dadosBackend.assinaturas);
          setPagamentos(dadosBackend.pagamentos);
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
            setCategorias(dadosLocais.categorias);
            setUsuarios(dadosLocais.usuarios);
            setCursos(dadosLocais.cursos);
            setModulos(dadosLocais.modulos);
            setAulas(dadosLocais.aulas);
            setMatriculas(dadosLocais.matriculas);
            setPlanos(dadosLocais.planos);
            setAssinaturas(dadosLocais.assinaturas);
            setPagamentos(dadosLocais.pagamentos);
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
  }, [temDadosInjetados]);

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

  const crudCategoriasBase = useMemo(
    () => criarFabricaCrud(setCategorias, 'cat', CHAVES_STORAGE.CATEGORIAS, online),
    [online]
  );
  const crudCursos = useMemo(
    () => criarFabricaCrud(setCursos, 'cur', CHAVES_STORAGE.CURSOS, online),
    [online]
  );
  const crudUsuariosBase = useMemo(
    () => criarFabricaCrud(setUsuarios, 'usr', CHAVES_STORAGE.USUARIOS, online),
    [online]
  );
  const crudModulos = useMemo(
    () => criarFabricaCrud(setModulos, 'mod', CHAVES_STORAGE.MODULOS, online),
    [online]
  );
  const crudAulas = useMemo(
    () => criarFabricaCrud(setAulas, 'aul', CHAVES_STORAGE.AULAS, online),
    [online]
  );
  const crudMatriculas = useMemo(
    () => criarFabricaCrud(setMatriculas, 'mat', CHAVES_STORAGE.MATRICULAS, online),
    [online]
  );

  // ---- Exclusões protegidas por integridade referencial ----
  const excluirCategoria = useCallback((id) => {
    const categoria = categorias.find((c) => c.id === id);
    const verificacao = verificarExclusaoCategoria(categoria, cursos);
    if (!verificacao.permitido) {
      return { ok: false, motivo: verificacao.motivo };
    }
    crudCategoriasBase.remover(id);
    return { ok: true, motivo: null };
  }, [categorias, cursos, crudCategoriasBase]);

  const excluirUsuario = useCallback((id) => {
    const usuario = usuarios.find((u) => u.id === id);
    const verificacao = verificarExclusaoUsuario(usuario, { cursos, matriculas, assinaturas });
    if (!verificacao.permitido) {
      return { ok: false, motivo: verificacao.motivo };
    }
    crudUsuariosBase.remover(id);
    return { ok: true, motivo: null };
  }, [usuarios, cursos, matriculas, assinaturas, crudUsuariosBase]);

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
    setModulos((modulosAtuais) => {
      const modulosDoCurso = modulosAtuais
        .filter((m) => m.cursoId === id)
        .map((m) => m.id);
      const modulosRestantes = modulosAtuais.filter((m) => m.cursoId !== id);

      setAulas((aulasAtuais) => {
        const aulasRemovidas = aulasAtuais.filter((a) => modulosDoCurso.includes(a.moduloId));
        const aulasRestantes = aulasAtuais.filter(
          (a) => !modulosDoCurso.includes(a.moduloId)
        );
        salvarColecao(CHAVES_STORAGE.AULAS, aulasRestantes);

        if (onlineRef.current) {
          aulasRemovidas.forEach((a) =>
            apiRemover(ENDPOINTS.AULAS, a.id).catch(() => {})
          );
        }

        return aulasRestantes;
      });

      salvarColecao(CHAVES_STORAGE.MODULOS, modulosRestantes);

      if (onlineRef.current) {
        modulosDoCurso.forEach((mId) =>
          apiRemover(ENDPOINTS.MODULOS, mId).catch(() => {})
        );
      }

      return modulosRestantes;
    });

    setMatriculas((matriculasAtuais) => {
      const matriculasRemovidas = matriculasAtuais.filter((mat) => mat.cursoId === id);
      const matriculasRestantes = matriculasAtuais.filter((mat) => mat.cursoId !== id);
      salvarColecao(CHAVES_STORAGE.MATRICULAS, matriculasRestantes);

      if (onlineRef.current) {
        matriculasRemovidas.forEach((mat) =>
          apiRemover(ENDPOINTS.MATRICULAS, mat.id).catch(() => {})
        );
      }

      return matriculasRestantes;
    });

    setCursos((cursosAtuais) => {
      const cursosRestantes = cursosAtuais.filter((c) => c.id !== id);
      salvarColecao(CHAVES_STORAGE.CURSOS, cursosRestantes);

      if (onlineRef.current) {
        apiRemover(ENDPOINTS.CURSOS, id).catch(() => {});
      }

      return cursosRestantes;
    });
  }, []);

  const removerModulo = useCallback((id) => {
    if (!id) return;
    setAulas((aulasAtuais) => {
      const aulasRemovidas = aulasAtuais.filter((a) => a.moduloId === id);
      const aulasRestantes = aulasAtuais.filter((a) => a.moduloId !== id);
      salvarColecao(CHAVES_STORAGE.AULAS, aulasRestantes);

      if (onlineRef.current) {
        aulasRemovidas.forEach((a) =>
          apiRemover(ENDPOINTS.AULAS, a.id).catch(() => {})
        );
      }

      return aulasRestantes;
    });
    setModulos((modulosAtuais) => {
      const modulosRestantes = modulosAtuais.filter((m) => m.id !== id);
      salvarColecao(CHAVES_STORAGE.MODULOS, modulosRestantes);

      if (onlineRef.current) {
        apiRemover(ENDPOINTS.MODULOS, id).catch(() => {});
      }

      return modulosRestantes;
    });
  }, []);

  // ---- Regras de negócio com backend ----
  const alternarConclusao = useCallback((matriculaId) => {
    if (!matriculaId) return;
    setMatriculas((atual) => {
      const novo = aplicarAlternanciaConclusao(atual, matriculaId);
      salvarColecao(CHAVES_STORAGE.MATRICULAS, novo);

      const matricula = novo.find((m) => m.id === matriculaId);
      if (onlineRef.current && matricula) {
        apiPatch(ENDPOINTS.MATRICULAS, matriculaId, {
          concluida: matricula.concluida,
          certificadoEmitido: matricula.certificadoEmitido,
          dataEmissao: matricula.dataEmissao ?? null,
        }).catch(() => {});
      }

      return novo;
    });
  }, []);

  const emitirCertificado = useCallback((matriculaId) => {
    const previa = aplicarEmissaoCertificado(matriculas, matriculaId);
    if (!previa.emitido) {
      return { ok: false, motivo: previa.motivo };
    }
    const dataEmissao = hojeIso();
    setMatriculas((atual) => {
      const resultado = aplicarEmissaoCertificado(atual, matriculaId, dataEmissao);
      salvarColecao(CHAVES_STORAGE.MATRICULAS, resultado.matriculas);

      // Certificado já emitido mantém a data original.
      const emitida = resultado.matriculas.find((m) => m.id === matriculaId);
      if (onlineRef.current) {
        apiPatch(ENDPOINTS.MATRICULAS, matriculaId, {
          certificadoEmitido: true,
          dataEmissao: emitida?.dataEmissao ?? null,
        }).catch(() => {});
      }

      return resultado.matriculas;
    });
    return { ok: true, motivo: null };
  }, [matriculas]);

  const alternarAssinatura = useCallback((assinaturaId) => {
    if (!assinaturaId) return;
    setAssinaturas((atual) => {
      const novo = atual.map((a) =>
        a.id === assinaturaId ? { ...a, ativa: !a.ativa } : a
      );
      salvarColecao(CHAVES_STORAGE.ASSINATURAS, novo);

      const assinatura = novo.find((a) => a.id === assinaturaId);
      if (onlineRef.current && assinatura) {
        apiPatch(ENDPOINTS.ASSINATURAS, assinaturaId, { ativa: assinatura.ativa }).catch(() => {});
      }

      return novo;
    });
  }, []);

  const registrarPagamento = useCallback((pagamentoId) => {
    if (!pagamentoId) return;
    setPagamentos((atual) => {
      // Grava a data do recebimento: é ela que posiciona a receita no
      // tempo no dashboard financeiro (o campo `data` é o vencimento).
      const alteracao = { status: 'Pago', dataPagamento: hojeIso() };
      const novo = atual.map((p) =>
        p.id === pagamentoId && p.status !== 'Pago' ? { ...p, ...alteracao } : p
      );
      salvarColecao(CHAVES_STORAGE.PAGAMENTOS, novo);

      if (onlineRef.current) {
        apiPatch(ENDPOINTS.PAGAMENTOS, pagamentoId, alteracao).catch(() => {});
      }

      return novo;
    });
  }, []);

  // ---- Sincronização manual com o backend ----
  const sincronizarComBackend = useCallback(async () => {
    try {
      const dados = await carregarTodosDoBackend();
      setCategorias(dados.categorias);
      setUsuarios(dados.usuarios);
      setCursos(dados.cursos);
      setModulos(dados.modulos);
      setAulas(dados.aulas);
      setMatriculas(dados.matriculas);
      setPlanos(dados.planos);
      setAssinaturas(dados.assinaturas);
      setPagamentos(dados.pagamentos);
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
  }, []);

  // ---- Restauração dos dados iniciais de demonstração ----
  const restaurarPadroes = useCallback(async () => {
    const padroes = await restaurarDadosIniciais();
    setCategorias(padroes.categorias);
    setUsuarios(padroes.usuarios);
    setCursos(padroes.cursos);
    setModulos(padroes.modulos);
    setAulas(padroes.aulas);
    setMatriculas(padroes.matriculas);
    setPlanos(padroes.planos);
    setAssinaturas(padroes.assinaturas);
    setPagamentos(padroes.pagamentos);
    return padroes;
  }, []);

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
