import React, { createContext, useContext, useState, useCallback, useRef, useEffect, useMemo } from 'react';
import { Animated, Text, AccessibilityInfo, Platform } from 'react-native';
import { espaco, raio } from '../theme';
import { useEstilos, useTema } from '../theme/useTema';
import { dispararHaptico } from '../services/haptics';

/**
 * Feedback visual global das ações (Etapa 3).
 *
 * Além de exibir a mensagem, o componente:
 *  - marca a região com accessibilityLiveRegion="polite" (Android), para que
 *    o leitor de tela anuncie a mudança sem interromper a leitura em curso;
 *  - dispara AccessibilityInfo.announceForAccessibility no iOS, que não
 *    possui live region equivalente;
 *  - dispara o feedback tátil correspondente ao tipo do aviso, pelo serviço
 *    central `services/haptics` (que respeita a preferência do usuário).
 *
 * mostrar(mensagem, tipo, { haptico })
 *   tipo: 'sucesso' | 'erro' | 'aviso' | 'info'
 *   haptico: sobrescreve o padrão do tipo — nome do serviço ('medium',
 *            'warning'...) ou null para não vibrar.
 */

const HAPTICO_POR_TIPO = {
  sucesso: 'success',
  erro: 'error',
  aviso: 'warning',
  info: null, // mensagens de andamento ("Preparando...") não vibram
};

const FeedbackContext = createContext(null);

const DURACAO_MS = 2600;

export function FeedbackProvider({ children }) {
  const [aviso, setAviso] = useState(null); // { mensagem, tipo }
  const [opacidade] = useState(() => new Animated.Value(0));
  const temporizador = useRef(null);
  const { cores } = useTema();
  const estilos = useEstilos(criarEstilos);

  const esconder = useCallback(() => {
    Animated.timing(opacidade, { toValue: 0, duration: 180, useNativeDriver: true })
      .start(({ finished }) => { if (finished) setAviso(null); });
  }, [opacidade]);

  const mostrar = useCallback((mensagem, tipo = 'sucesso', opcoes = {}) => {
    const haptico = 'haptico' in opcoes ? opcoes.haptico : HAPTICO_POR_TIPO[tipo];
    dispararHaptico(haptico);
    setAviso({ mensagem, tipo });
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(mensagem);

    Animated.timing(opacidade, { toValue: 1, duration: 180, useNativeDriver: true }).start();
    if (temporizador.current) clearTimeout(temporizador.current);
    temporizador.current = setTimeout(esconder, DURACAO_MS);
  }, [opacidade, esconder]);

  useEffect(() => () => { if (temporizador.current) clearTimeout(temporizador.current); }, []);

  const paleta = {
    sucesso: { fundo: cores.sucesso },
    erro: { fundo: cores.erro },
    aviso: { fundo: cores.aviso },
    info: { fundo: cores.primariaEscura },
  }[aviso?.tipo ?? 'sucesso'];

  const valorContexto = useMemo(() => ({ mostrar }), [mostrar]);

  return (
    <FeedbackContext.Provider value={valorContexto}>
      {children}
      {aviso && (
        <Animated.View
          pointerEvents="none"
          style={[estilos.barra, { backgroundColor: paleta.fundo, opacity: opacidade }]}
          accessibilityLiveRegion="polite"
          accessibilityRole="alert"
        >
          <Text style={estilos.texto}>{aviso.mensagem}</Text>
        </Animated.View>
      )}
    </FeedbackContext.Provider>
  );
}

export function useFeedback() {
  const ctx = useContext(FeedbackContext);
  if (!ctx) throw new Error('useFeedback precisa estar dentro de <FeedbackProvider>.');
  return ctx;
}

const criarEstilos = ({ cores, tipografia, sombra }) => ({
  barra: {
    position: 'absolute',
    left: espaco.lg,
    right: espaco.lg,
    bottom: 96, // acima da barra de abas
    paddingVertical: espaco.md,
    paddingHorizontal: espaco.lg,
    borderRadius: raio.md,
    ...sombra,
  },
  texto: { ...tipografia.corpo, color: cores.sobrePrimaria, fontWeight: '600' },
});
