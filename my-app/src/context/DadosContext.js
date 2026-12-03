import React, {
  createContext,
  useContext,
  useMemo,
  useState,
  useCallback,
  useEffect,
  useRef,
  useSyncExternalStore,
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
import { carregarTodosOsDados, restaurarDadosIniciais } from '../services/storage';
import { ENDPOINTS } from '../services/api';
import { gravar, op } from '../services/repositorio';
import {
  anunciarAlteracao,
  limparFila,
  devolverFalhas,
  descartarFalhas as descartarFalhasDaFila,
  executarSerializado,
} from '../services/fila';
import {
  assinar,
  obterEstado,
  definirOnline,
  sincronizar,
  iniciarMonitoramento,
  atualizarContagens,
  agendarProcessamento,
} from '../services/sincronizacao';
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
 * Camada de acesso a dados da aplicação — fachada sobre os serviços.
 *
 * Expõe o estado das coleções e as ações das telas. Cada ação:
 *   1. calcula o novo valor a partir do estado atual (colecoesRef);
 *   2. publica-o no estado React (a tela muda na hora);
 *   3. entrega coleções e operações remotas ao repositório, que grava a fila
 *      e o AsyncStorage. O envio ao servidor é feito pela sincronização.
 *
 * Nenhuma ação fala com a API diretamente. Os dados do servidor só
 * substituem os locais quando não há nada pendente nem recusado.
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

function extrairColecoes(dados) {
  return NOMES_COLECOES.reduce((acc, nome) => ({ ...acc, [nome]: dados[nome] }), {});
}

// A tela já mudou; a gravação segue em segundo plano e falhas são registradas.
function persistir(colecoes, operacoes) {
  gravar(colecoes, operacoes).catch((erro) =>
    console.warn('[DadosContext] Falha ao gravar alteração no aparelho:', erro.message)
  );
}

export function DadosProvider({ children, dadosIniciais }) {
  const temDadosInjetados = Boolean(dadosIniciais);
  const onlineInjetado = Boolean(dadosIniciais?.online);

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
  const [fonteInicial, setFonteInicial] = useState(dadosIniciais?.fonteInicial ?? 'local');
  // Tela de carregamento acompanha o tema (o provider fica dentro de PreferenciasProvider).
  const { cores, tipografia } = useTema();

  // Fonte única de "online", pendências e falhas: o serviço de sincronização.
  const sincronizacao = useSyncExternalStore(assinar, obterEstado, obterEstado);
  const { online, pendentes, falhas, sincronizando } = sincronizacao;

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

  const aplicarDadosDoServidor = useCallback(
    (dados) => definirColecoes(extrairColecoes(dados)),
    [definirColecoes]
  );

  // Dados injetados (testes e demonstrações) definem o estado de conexão inicial.
  useEffect(() => {
    if (temDadosInjetados) definirOnline(onlineInjetado);
  }, [temDadosInjetados, onlineInjetado]);

  // ---- Abertura: dados locais → envia a fila → baixa o servidor (se nada pendente) ----
  useEffect(() => {
    if (temDadosInjetados) return undefined;

    let montado = true;
    const aoReceberDados = (dados) => {
      if (montado) aplicarDadosDoServidor(dados);
    };

    async function inicializarDados() {
      try {
        const dadosLocais = await carregarTodosOsDados();
        if (montado) definirColecoes(extrairColecoes(dadosLocais));

        const resultado = await sincronizar({ aoReceberDados });
        if (!resultado.sucesso) {
          console.warn('[DadosContext] Usando dados locais:', resultado.erro);
        }
        if (montado) setFonteInicial(resultado.sucesso ? 'backend' : 'local');
      } catch (erro) {
        console.error('[DadosContext] Erro ao carregar os dados:', erro);
      } finally {
        if (montado) setCarregando(false);
      }
    }

    inicializarDados();
    // Verificação periódica: reconecta, reenvia pendências e baixa o servidor.
    const pararMonitoramento = iniciarMonitoramento({ aoReceberDados });

    return () => {
      montado = false;
      pararMonitoramento();
    };
  }, [temDadosInjetados, definirColecoes, aplicarDadosDoServidor]);

  // ---- CRUD genérico ----
  // Cada operação lê a coleção atual do ref, calcula o novo valor, publica-o
  // e entrega a gravação ao repositório. Nenhum efeito colateral roda dentro
  // de um updater de setState.
  const criarRegistro = useCallback((nome, prefixo, dados) => {
    if (!dados || typeof dados !== 'object') {
      throw new Error('Dados inválidos para criação de registro.');
    }
    const registro = { ...dados, id: novoId(prefixo) };
    const novo = [...colecoesRef.current[nome], registro];
    definirColecao(nome, novo);
    persistir({ [nome]: novo }, [op.criar(PREFIXO_ENDPOINT[prefixo], registro)]);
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
    persistir({ [nome]: novo }, [op.substituir(PREFIXO_ENDPOINT[prefixo], id, atualizado)]);
    return atualizado;
  }, [definirColecao]);

  const removerRegistro = useCallback((nome, prefixo, id) => {
    if (!id) return;
    const novo = colecoesRef.current[nome].filter((item) => item.id !== id);
    definirColecao(nome, novo);
    persistir({ [nome]: novo }, [op.remover(PREFIXO_ENDPOINT[prefixo], id)]);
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

  // ---- Remoções em cascata (filhos antes do pai, na fila) ----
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
    persistir(novo, [
      ...aulasRemovidas.map((a) => op.remover(ENDPOINTS.AULAS, a.id)),
      ...modulosDoCurso.map((mId) => op.remover(ENDPOINTS.MODULOS, mId)),
      ...matriculasRemovidas.map((mat) => op.remover(ENDPOINTS.MATRICULAS, mat.id)),
      op.remover(ENDPOINTS.CURSOS, id),
    ]);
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
    persistir(novo, [
      ...aulasRemovidas.map((a) => op.remover(ENDPOINTS.AULAS, a.id)),
      op.remover(ENDPOINTS.MODULOS, id),
    ]);
  }, [definirColecoes]);

  // ---- Regras de negócio ----
  const alternarConclusao = useCallback((matriculaId) => {
    if (!matriculaId) return;
    const novo = aplicarAlternanciaConclusao(colecoesRef.current.matriculas, matriculaId);
    const matricula = novo.find((m) => m.id === matriculaId);
    if (!matricula) return;
    definirColecao('matriculas', novo);
    persistir({ matriculas: novo }, [
      op.alterar(ENDPOINTS.MATRICULAS, matriculaId, {
        concluida: matricula.concluida,
        certificadoEmitido: matricula.certificadoEmitido,
        dataEmissao: matricula.dataEmissao ?? null,
      }),
    ]);
  }, [definirColecao]);

  const emitirCertificado = useCallback((matriculaId) => {
    const anteriores = colecoesRef.current.matriculas;
    const resultado = aplicarEmissaoCertificado(anteriores, matriculaId, hojeIso());
    if (!resultado.emitido) {
      return { ok: false, motivo: resultado.motivo };
    }
    // Certificado já emitido: nada muda e nada é enviado.
    if (resultado.matriculas === anteriores) return { ok: true, motivo: null };

    const emitida = resultado.matriculas.find((m) => m.id === matriculaId);
    definirColecao('matriculas', resultado.matriculas);
    persistir({ matriculas: resultado.matriculas }, [
      op.alterar(ENDPOINTS.MATRICULAS, matriculaId, {
        certificadoEmitido: true,
        dataEmissao: emitida?.dataEmissao ?? null,
      }),
    ]);
    return { ok: true, motivo: null };
  }, [definirColecao]);

  const alternarAssinatura = useCallback((assinaturaId) => {
    if (!assinaturaId) return;
    const assinatura = colecoesRef.current.assinaturas.find((a) => a.id === assinaturaId);
    if (!assinatura) return;
    const ativa = !assinatura.ativa;
    const novo = colecoesRef.current.assinaturas.map((a) =>
      a.id === assinaturaId ? { ...a, ativa } : a
    );
    definirColecao('assinaturas', novo);
    persistir({ assinaturas: novo }, [op.alterar(ENDPOINTS.ASSINATURAS, assinaturaId, { ativa })]);
  }, [definirColecao]);

  const registrarPagamento = useCallback((pagamentoId) => {
    if (!pagamentoId) return;
    const pagamento = colecoesRef.current.pagamentos.find((p) => p.id === pagamentoId);
    // Já pago: nada muda (reenviar sobrescreveria a data do recebimento no servidor).
    if (!pagamento || pagamento.status === 'Pago') return;
    // Grava a data do recebimento: é ela que posiciona a receita no
    // tempo no dashboard financeiro (o campo `data` é o vencimento).
    const alteracao = { status: 'Pago', dataPagamento: hojeIso() };
    const novo = colecoesRef.current.pagamentos.map((p) =>
      p.id === pagamentoId ? { ...p, ...alteracao } : p
    );
    definirColecao('pagamentos', novo);
    persistir({ pagamentos: novo }, [op.alterar(ENDPOINTS.PAGAMENTOS, pagamentoId, alteracao)]);
  }, [definirColecao]);

  // ---- Sincronização manual (botão "Sincronizar com servidor") ----
  const sincronizarComBackend = useCallback(async () => {
    const resultado = await sincronizar({ aoReceberDados: aplicarDadosDoServidor });
    if (!resultado.sucesso) {
      console.warn('[DadosContext] Sincronização incompleta:', resultado.erro);
    }
    return { sucesso: resultado.sucesso, erro: resultado.erro, pendentes: resultado.pendentes };
  }, [aplicarDadosDoServidor]);

  // ---- Alterações recusadas pelo servidor ----
  const tentarFalhasNovamente = useCallback(async () => {
    await devolverFalhas();
    await atualizarContagens();
    agendarProcessamento();
  }, []);

  const descartarFalhas = useCallback(async () => {
    await descartarFalhasDaFila();
    await atualizarContagens();
  }, []);

  // ---- Restauração dos dados iniciais de demonstração ----
  // Só no aparelho: descarta pendências e recusas. Com o servidor conectado,
  // os dados dele voltam na próxima sincronização.
  const restaurarPadroes = useCallback(async () => {
    anunciarAlteracao(); // invalida um download em andamento
    await limparFila();
    await descartarFalhasDaFila();
    const padroes = await executarSerializado(() => restaurarDadosIniciais());
    definirColecoes(extrairColecoes(padroes));
    await atualizarContagens();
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
      pendentes,
      falhas,
      sincronizando,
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
      tentarFalhasNovamente,
      descartarFalhas,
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
      pendentes,
      falhas,
      sincronizando,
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
      tentarFalhasNovamente,
      descartarFalhas,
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
