import React, { createContext, useContext, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Appearance, useColorScheme } from 'react-native';
import {
  carregarPreferencias,
  salvarPreferencias,
  PREFERENCIAS_PADRAO,
} from '../services/storage.js';
import { obterCores, coresClaro } from '../theme/index.js';
import { configurarHaptics } from '../services/haptics.js';

/**
 * Fonte única de verdade das preferências globais do app (tema, bibliografia,
 * aluno ativo...). Consumido pela tela de Configurações, que as altera, e
 * por qualquer tela ou componente que dependa delas.
 *
 * TEMA
 *  - `modoTema` é a escolha do usuário: 'claro', 'escuro' ou 'sistema'
 *    (acompanha a aparência do sistema operacional). É o valor persistido.
 *  - `tema` é o tema efetivamente aplicado: sempre 'claro' ou 'escuro'.
 */
export const MODOS_TEMA = ['claro', 'escuro', 'sistema'];

export function resolverTema(modoTema, esquemaSistema) {
  if (modoTema === 'sistema') return esquemaSistema === 'dark' ? 'escuro' : 'claro';
  return modoTema === 'escuro' ? 'escuro' : 'claro';
}

/**
 * Faz os elementos nativos (alertas, teclado, seletores) seguirem o tema
 * escolhido no app. No modo 'sistema' a substituição é desfeita.
 */
function aplicarAparenciaNativa(modoTema) {
  try {
    const valor = modoTema === 'escuro' ? 'dark' : modoTema === 'claro' ? 'light' : 'unspecified';
    Appearance.setColorScheme?.(valor);
  } catch {
    // Ambiente sem módulo nativo de aparência (ex.: testes): nada a fazer.
  }
}

const PreferenciasContext = createContext(null);

export function PreferenciasProvider({ children }) {
  const [preferencias, setPreferencias] = useState(PREFERENCIAS_PADRAO);
  const [carregado, setCarregado] = useState(false);
  // Valor mais recente, lido pelas ações: duas alterações no mesmo evento se
  // acumulam sem depender de um updater de setState (que não pode gravar).
  const preferenciasRef = useRef(PREFERENCIAS_PADRAO);

  // Carrega preferências persistidas no AsyncStorage ao iniciar
  useEffect(() => {
    let ativo = true;
    async function inicializar() {
      try {
        const salvas = await carregarPreferencias();
        if (ativo) {
          preferenciasRef.current = salvas;
          setPreferencias(salvas);
          setCarregado(true);
        }
      } catch {
        if (ativo) {
          setCarregado(true);
        }
      }
    }
    inicializar();
    return () => {
      ativo = false;
    };
  }, []);

  const esquemaSistema = useColorScheme();
  const modoTema = MODOS_TEMA.includes(preferencias.tema) ? preferencias.tema : 'claro';
  const tema = resolverTema(modoTema, esquemaSistema);

  useEffect(() => {
    if (carregado) aplicarAparenciaNativa(modoTema);
  }, [modoTema, carregado]);

  // O serviço de háptico é usado fora da árvore React (serviços, contextos),
  // então recebe a preferência por configuração, e não por hook.
  const hapticsHabilitado = preferencias.hapticsHabilitado !== false;
  useEffect(() => {
    configurarHaptics({ habilitado: hapticsHabilitado });
  }, [hapticsHabilitado]);

  // Atualiza e persiste alterações
  const atualizarPreferencias = useCallback(async (atualizacoes) => {
    const novas = { ...preferenciasRef.current, ...atualizacoes };
    preferenciasRef.current = novas;
    setPreferencias(novas);
    // Persiste assincronamente no AsyncStorage, fora do updater de estado
    salvarPreferencias(novas).catch(() => {});
  }, []);

  // Alterna a partir do tema em uso; sai do modo 'sistema' se estiver nele.
  const alternarTema = useCallback(() => {
    atualizarPreferencias({ tema: tema === 'escuro' ? 'claro' : 'escuro' });
  }, [tema, atualizarPreferencias]);

  const definirTema = useCallback((novoModo) => {
    if (MODOS_TEMA.includes(novoModo)) {
      atualizarPreferencias({ tema: novoModo });
    }
  }, [atualizarPreferencias]);

  const alternarBibliografia = useCallback(() => {
    atualizarPreferencias({ exibirBibliografia: !preferenciasRef.current.exibirBibliografia });
  }, [atualizarPreferencias]);

  const definirAlunoAtivo = useCallback((alunoId) => {
    atualizarPreferencias({ alunoAtivoId: alunoId || null });
  }, [atualizarPreferencias]);

  const alternarNotificacoes = useCallback(() => {
    atualizarPreferencias({ notificacoesHabilitadas: !preferenciasRef.current.notificacoesHabilitadas });
  }, [atualizarPreferencias]);

  const definirHaptics = useCallback((ligado) => {
    atualizarPreferencias({ hapticsHabilitado: Boolean(ligado) });
  }, [atualizarPreferencias]);

  const redefinirPreferencias = useCallback(async () => {
    preferenciasRef.current = PREFERENCIAS_PADRAO;
    setPreferencias(PREFERENCIAS_PADRAO);
    await salvarPreferencias(PREFERENCIAS_PADRAO);
  }, []);

  // Cores dinâmicas ativas para o tema atual
  const coresTema = useMemo(() => obterCores(tema), [tema]);

  const valor = useMemo(() => ({
    tema,
    modoTema,
    coresTema,
    exibirBibliografia: preferencias.exibirBibliografia,
    alunoAtivoId: preferencias.alunoAtivoId,
    notificacoesHabilitadas: preferencias.notificacoesHabilitadas,
    hapticsHabilitado,
    carregado,
    alternarTema,
    definirTema,
    alternarBibliografia,
    definirAlunoAtivo,
    alternarNotificacoes,
    definirHaptics,
    redefinirPreferencias,
  }), [
    preferencias,
    tema,
    modoTema,
    coresTema,
    carregado,
    alternarTema,
    definirTema,
    alternarBibliografia,
    definirAlunoAtivo,
    alternarNotificacoes,
    definirHaptics,
    redefinirPreferencias,
    hapticsHabilitado,
  ]);

  return (
    <PreferenciasContext.Provider value={valor}>
      {children}
    </PreferenciasContext.Provider>
  );
}

/**
 * Hook para acessar o estado global de preferências em qualquer tela ou componente.
 * Retorna valores seguros caso seja executado fora do Provider (ex.: testes isolados).
 */
export function usePreferencias() {
  const contexto = useContext(PreferenciasContext);
  if (!contexto) {
    return {
      tema: 'claro',
      modoTema: 'claro',
      coresTema: coresClaro,
      exibirBibliografia: true,
      alunoAtivoId: null,
      notificacoesHabilitadas: true,
      hapticsHabilitado: true,
      carregado: true,
      alternarTema: () => {},
      definirTema: () => {},
      alternarBibliografia: () => {},
      definirAlunoAtivo: () => {},
      alternarNotificacoes: () => {},
      definirHaptics: () => {},
      redefinirPreferencias: async () => {},
    };
  }
  return contexto;
}

export default PreferenciasContext;
