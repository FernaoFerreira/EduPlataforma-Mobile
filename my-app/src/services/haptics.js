/**
 * Feedback tátil (háptico) centralizado — EduPlataforma Mobile.
 *
 * Toda vibração de interface passa por aqui; componentes e telas não
 * chamam o expo-haptics diretamente. O serviço:
 *  - respeita a preferência global "Feedback tátil" (definida pelo
 *    PreferenciasContext via `configurarHaptics`);
 *  - ignora plataformas sem motor háptico (web) e engole qualquer falha da
 *    biblioteca: o háptico nunca interrompe a operação que o disparou;
 *  - descarta disparos que chegam colados no anterior (janela de 60 ms),
 *    evitando vibração dupla quando dois caminhos reagem ao mesmo toque.
 *
 * HIERARQUIA (do mais leve ao mais forte)
 *   selection() troca de aba, filtro, opção, interruptor
 *   light()     ação simples: abrir formulário, expandir item
 *   medium()    exclusão confirmada, ação importante
 *   heavy()     reservado; nenhuma interação atual usa
 *   success()   operação concluída com sucesso
 *   warning()   abertura de confirmação destrutiva, cancelamentos
 *   error()     operação inválida ou falha
 */

const JANELA_DUPLICIDADE_MS = 60;

let habilitado = true;
let ultimoDisparo = -Infinity;
let bibliotecaInjetada = null;
let relogio = () => Date.now();

function carregarBiblioteca() {
  if (bibliotecaInjetada) return bibliotecaInjetada;
  try {
    // require tardio: mantém o módulo utilizável em Node puro (test/*.mjs).
    return require('expo-haptics');
  } catch {
    return null;
  }
}

function plataformaSuportada() {
  if (bibliotecaInjetada) return true;
  try {
    const { Platform } = require('react-native');
    return Platform.OS === 'ios' || Platform.OS === 'android';
  } catch {
    return false;
  }
}

/**
 * Executa um disparo. Retorna true se a vibração foi solicitada ao sistema.
 */
function disparar(executar) {
  if (!habilitado || !plataformaSuportada()) return false;

  const agora = relogio();
  if (agora - ultimoDisparo < JANELA_DUPLICIDADE_MS) return false;

  const Haptics = carregarBiblioteca();
  if (!Haptics) return false;

  ultimoDisparo = agora;
  try {
    const promessa = executar(Haptics);
    if (promessa && typeof promessa.catch === 'function') promessa.catch(() => {});
    return true;
  } catch {
    return false;
  }
}

const NOTIFICACAO = { success: 'Success', warning: 'Warning', error: 'Error' };
const IMPACTO = { light: 'Light', medium: 'Medium', heavy: 'Heavy' };

const notificar = (tipo) => disparar((H) =>
  H.notificationAsync(H.NotificationFeedbackType?.[NOTIFICACAO[tipo]] ?? tipo));
const impactar = (forca) => disparar((H) =>
  H.impactAsync(H.ImpactFeedbackStyle?.[IMPACTO[forca]] ?? forca));

const haptics = {
  selection: () => disparar((H) => H.selectionAsync()),
  light: () => impactar('light'),
  medium: () => impactar('medium'),
  heavy: () => impactar('heavy'),
  success: () => notificar('success'),
  warning: () => notificar('warning'),
  error: () => notificar('error'),
};

export const TIPOS_HAPTICO = Object.keys(haptics);

/** Dispara pelo nome ('success', 'light'...). Nome desconhecido ou vazio: nada. */
export function dispararHaptico(tipo) {
  const fn = tipo ? haptics[tipo] : null;
  return fn ? fn() : false;
}

/** Liga/desliga globalmente. Chamado pelo PreferenciasContext. */
export function configurarHaptics({ habilitado: valor }) {
  habilitado = valor !== false;
}

export function hapticsHabilitado() {
  return habilitado;
}

/** Apenas para testes: injeta biblioteca/relógio falsos e zera o estado. */
export function __definirAmbienteHaptics({ biblioteca = null, agora = null } = {}) {
  bibliotecaInjetada = biblioteca;
  relogio = agora || (() => Date.now());
  ultimoDisparo = -Infinity;
  habilitado = true;
}

export default haptics;
