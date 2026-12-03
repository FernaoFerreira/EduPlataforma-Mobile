import { StyleSheet } from 'react-native';
import { usePreferencias } from '../context/PreferenciasContext';
import { obterTema } from './index';

/**
 * Tema ativo (cores, tipografia, sombra e medidas), já resolvido a partir
 * da preferência do usuário — inclusive no modo "automático", que segue o
 * sistema operacional. Re-renderiza o componente quando o tema muda.
 */
export function useTema() {
  const { tema } = usePreferencias();
  return obterTema(tema);
}

// fábrica de estilos → { claro: StyleSheet, escuro: StyleSheet }
const cacheEstilos = new WeakMap();

/**
 * Cria (uma única vez por tema) e devolve a folha de estilos do componente.
 *
 * `fabrica` recebe o tema e devolve o objeto de estilos. Ela deve ser
 * declarada fora do componente, para que o cache funcione — assim a troca
 * de tema não recria estilos a cada renderização.
 */
export function useEstilos(fabrica) {
  const tema = useTema();
  let porTema = cacheEstilos.get(fabrica);
  if (!porTema) {
    porTema = {};
    cacheEstilos.set(fabrica, porTema);
  }
  if (!porTema[tema.nome]) {
    porTema[tema.nome] = StyleSheet.create(fabrica(tema));
  }
  return porTema[tema.nome];
}
