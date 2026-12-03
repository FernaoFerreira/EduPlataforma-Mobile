import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { espaco, raio, alvo } from '../theme';
import { useEstilos } from '../theme/useTema';
import haptics from '../services/haptics';

/**
 * Opção liga/desliga com título e descrição visíveis.
 *
 * A linha inteira é o alvo de toque (Lei de Fitts) e o leitor de tela
 * anuncia o papel de interruptor e o estado marcado/desmarcado. O título e a
 * descrição podem mudar com o estado, para dizer em texto o que está valendo.
 */
export default function Interruptor({ ligado, onAlternar, titulo, descricao, rotulo, dica, estilo }) {
  const estilos = useEstilos(criarEstilos);

  return (
    <Pressable
      onPress={() => {
        haptics.selection();
        onAlternar(!ligado);
      }}
      accessibilityRole="switch"
      accessibilityLabel={rotulo || titulo}
      accessibilityHint={dica}
      accessibilityState={{ checked: ligado }}
      style={({ pressed }) => [estilos.interruptor, pressed && estilos.pressionado, estilo]}
    >
      <View style={[estilos.marcador, ligado && estilos.marcadorAtivo]}>
        <Text style={estilos.marcadorTexto}>{ligado ? '✓' : ''}</Text>
      </View>
      <View style={estilos.textos}>
        <Text style={estilos.titulo}>{titulo}</Text>
        {!!descricao && <Text style={estilos.descricao}>{descricao}</Text>}
      </View>
    </Pressable>
  );
}

const criarEstilos = ({ cores, tipografia }) => ({
  interruptor: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco.md,
    minHeight: alvo.confortavel,
    padding: espaco.lg,
    backgroundColor: cores.papel,
    borderRadius: raio.md,
    borderWidth: 1.5,
    borderColor: cores.borda,
  },
  pressionado: { backgroundColor: cores.primariaClara },
  marcador: {
    width: 28,
    height: 28,
    borderRadius: raio.sm,
    borderWidth: 2,
    borderColor: cores.bordaForte,
    alignItems: 'center',
    justifyContent: 'center',
  },
  marcadorAtivo: { backgroundColor: cores.primaria, borderColor: cores.primaria },
  marcadorTexto: { color: cores.sobrePrimaria, fontWeight: '700' },
  textos: { flex: 1 },
  titulo: { ...tipografia.corpoForte },
  descricao: { ...tipografia.apoio },
});
