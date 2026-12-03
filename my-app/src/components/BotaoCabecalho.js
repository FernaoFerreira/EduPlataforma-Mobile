import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { espaco, raio, alvo } from '../theme';
import { useEstilos } from '../theme/useTema';
import haptics from '../services/haptics';

/**
 * Ação de texto no cabeçalho das pilhas (ex.: "Categorias" em Cursos).
 */
export function BotaoCabecalho({ texto, onPress, rotulo, dica, tamanhoTexto }) {
  const estilos = useEstilos(criarEstilos);
  return (
    <Pressable
      onPress={() => {
        haptics.light();
        onPress?.();
      }}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={rotulo || texto}
      accessibilityHint={dica}
      style={({ pressed }) => [estilos.acao, pressed && estilos.acaoPressionada]}
    >
      <Text style={[estilos.texto, tamanhoTexto && { fontSize: tamanhoTexto }]}>{texto}</Text>
    </Pressable>
  );
}

/**
 * Atalho para a tela de Configurações, presente no cabeçalho de todas as
 * áreas principais. A engrenagem é a única exceção à regra "ícone sempre com
 * rótulo" do app: é uma convenção universal, o espaço do cabeçalho é curto e
 * o leitor de tela anuncia "Configurações".
 */
export function BotaoConfiguracoes() {
  const navigation = useNavigation();
  return (
    <BotaoCabecalho
      texto="⚙"
      tamanhoTexto={22}
      rotulo="Configurações"
      dica="Abre as preferências do aplicativo, como o tema"
      onPress={() => navigation.navigate('Configuracoes')}
    />
  );
}

/** Agrupa mais de uma ação no mesmo cabeçalho. */
export function AcoesCabecalho({ children }) {
  const estilos = useEstilos(criarEstilos);
  return <View style={estilos.grupo}>{children}</View>;
}

const criarEstilos = ({ cores, tipografia }) => ({
  grupo: { flexDirection: 'row', alignItems: 'center', gap: espaco.xs },
  acao: {
    minHeight: alvo.minimo,
    minWidth: alvo.minimo,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: espaco.sm,
    borderRadius: raio.sm,
  },
  acaoPressionada: { backgroundColor: cores.primariaClara },
  texto: { ...tipografia.corpoForte, color: cores.primaria, fontSize: 15 },
});
