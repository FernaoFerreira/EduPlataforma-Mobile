import React, { createContext, useContext, useMemo, useState, useCallback } from 'react';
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
  verificarExclusaoCategoria,
  verificarExclusaoUsuario,
  aplicarAlternanciaConclusao,
  aplicarEmissaoCertificado,
  calcularReceitas,
} from '../utils/regrasNegocio';

/**
 * Camada de acesso a dados da aplicação.
 *
 * Hoje o estado vive em memória (Etapa 2 dispensa persistência). Toda a
 * interface consome os dados por este contexto, nunca pelo arquivo de seed
 * diretamente — assim, substituir este arquivo por chamadas HTTP não exige
 * alterar nenhuma tela.
 */

const DadosContext = createContext(null);

let contador = 0;
const novoId = (prefixo) => `${prefixo}-${Date.now()}-${contador++}`;

const criarCrudBase = (setter, prefixo) => ({
  criar: (dados) => {
    if (!dados || typeof dados !== 'object') {
      throw new Error('Dados inválidos para criação de registro.');
    }
    const registro = { ...dados, id: novoId(prefixo) };
    setter((atual) => [...atual, registro]);
    return registro;
  },
  atualizar: (id, dados) => {
    if (!id || !dados || typeof dados !== 'object') return;
    setter((atual) =>
      atual.map((item) => (item.id === id ? { ...item, ...dados, id: item.id } : item))
    );
  },
  remover: (id) => {
    if (!id) return;
    setter((atual) => atual.filter((item) => item.id !== id));
  },
});

export function DadosProvider({ children, dadosIniciais }) {
  const [categorias, setCategorias] = useState(dadosIniciais?.categorias ?? categoriasIniciais);
  const [usuarios, setUsuarios] = useState(dadosIniciais?.usuarios ?? usuariosIniciais);
  const [cursos, setCursos] = useState(dadosIniciais?.cursos ?? cursosIniciais);
  const [modulos, setModulos] = useState(dadosIniciais?.modulos ?? modulosIniciais);
  const [aulas, setAulas] = useState(dadosIniciais?.aulas ?? aulasIniciais);
  const [matriculas, setMatriculas] = useState(dadosIniciais?.matriculas ?? matriculasIniciais);
  const [planos] = useState(dadosIniciais?.planos ?? planosIniciais);
  const [assinaturas, setAssinaturas] = useState(dadosIniciais?.assinaturas ?? assinaturasIniciais);
  const [pagamentos, setPagamentos] = useState(dadosIniciais?.pagamentos ?? pagamentosIniciais);

  const crudCategoriasBase = useMemo(() => criarCrudBase(setCategorias, 'cat'), []);
  const crudCursos = useMemo(() => criarCrudBase(setCursos, 'cur'), []);
  const crudUsuariosBase = useMemo(() => criarCrudBase(setUsuarios, 'usr'), []);
  const crudModulos = useMemo(() => criarCrudBase(setModulos, 'mod'), []);
  const crudAulas = useMemo(() => criarCrudBase(setAulas, 'aul'), []);
  const crudMatriculas = useMemo(() => criarCrudBase(setMatriculas, 'mat'), []);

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

  // ---- Remoções em cascata: manter a hierarquia coerente ----
  const removerCurso = useCallback((id) => {
    if (!id) return;
    const idsModulos = new Set(modulos.filter((m) => m.cursoId === id).map((m) => m.id));
    setAulas((atual) => atual.filter((a) => !idsModulos.has(a.moduloId)));
    setModulos((atual) => atual.filter((m) => m.cursoId !== id));
    setMatriculas((atual) => atual.filter((mat) => mat.cursoId !== id));
    setCursos((atual) => atual.filter((c) => c.id !== id));
  }, [modulos]);

  const removerModulo = useCallback((id) => {
    if (!id) return;
    setAulas((atual) => atual.filter((a) => a.moduloId !== id));
    setModulos((atual) => atual.filter((m) => m.id !== id));
  }, []);

  // ---- Regras de negócio específicas ----
  const alternarConclusao = useCallback((matriculaId) => {
    if (!matriculaId) return;
    setMatriculas((atual) => aplicarAlternanciaConclusao(atual, matriculaId));
  }, []);

  const emitirCertificado = useCallback((matriculaId) => {
    const previa = aplicarEmissaoCertificado(matriculas, matriculaId);
    if (!previa.emitido) {
      return { ok: false, motivo: previa.motivo };
    }
    setMatriculas((atual) => aplicarEmissaoCertificado(atual, matriculaId).matriculas);
    return { ok: true, motivo: null };
  }, [matriculas]);

  const alternarAssinatura = useCallback((assinaturaId) => {
    if (!assinaturaId) return;
    setAssinaturas((atual) =>
      atual.map((a) => (a.id === assinaturaId ? { ...a, ativa: !a.ativa } : a))
    );
  }, []);

  const registrarPagamento = useCallback((pagamentoId) => {
    if (!pagamentoId) return;
    setPagamentos((atual) =>
      atual.map((p) => (p.id === pagamentoId ? { ...p, status: 'Pago' } : p))
    );
  }, []);

  // ---- Consultas derivadas ----
  const receitas = useMemo(() => calcularReceitas(pagamentos), [pagamentos]);

  const consultas = useMemo(() => ({
    categoriaPorId: (id) => categorias.find((c) => c.id === id),
    cursoPorId: (id) => cursos.find((c) => c.id === id),
    usuarioPorId: (id) => usuarios.find((u) => u.id === id),
    professores: () => usuarios.filter((u) => u.perfil === 'Professor'),
    alunos: () => usuarios.filter((u) => u.perfil === 'Aluno'),
    cursosDaCategoria: (categoriaId) => cursos.filter((c) => c.categoriaId === categoriaId),
    modulosDoCurso: (cursoId) =>
      modulos.filter((m) => m.cursoId === cursoId).sort((a, b) => a.ordem - b.ordem),
    aulasDoModulo: (moduloId) =>
      aulas.filter((a) => a.moduloId === moduloId).sort((a, b) => a.ordem - b.ordem),
    matriculasDoCurso: (cursoId) => matriculas.filter((m) => m.cursoId === cursoId),
    receitaConfirmada: () => receitas.confirmada,
    receitaPendente: () => receitas.pendente,
  }), [categorias, cursos, usuarios, modulos, aulas, matriculas, receitas]);

  const valor = useMemo(() => ({
    categorias, cursos, usuarios, modulos, aulas, matriculas, planos, assinaturas, pagamentos,
    crudCategorias, crudCursos, crudUsuarios, crudModulos, crudAulas, crudMatriculas,
    excluirCategoria, excluirUsuario,
    removerCurso, removerModulo,
    alternarConclusao, emitirCertificado, alternarAssinatura, registrarPagamento,
    ...consultas,
  }), [
    categorias, cursos, usuarios, modulos, aulas, matriculas, planos, assinaturas, pagamentos,
    crudCategorias, crudCursos, crudUsuarios, crudModulos, crudAulas, crudMatriculas,
    excluirCategoria, excluirUsuario,
    removerCurso, removerModulo,
    alternarConclusao, emitirCertificado, alternarAssinatura, registrarPagamento, consultas,
  ]);

  return <DadosContext.Provider value={valor}>{children}</DadosContext.Provider>;
}

export function useDados() {
  const ctx = useContext(DadosContext);
  if (!ctx) throw new Error('useDados precisa estar dentro de <DadosProvider>.');
  return ctx;
}
