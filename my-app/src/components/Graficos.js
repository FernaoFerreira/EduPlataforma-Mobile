import React, { useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import Svg, { Path, Circle, Line, G } from 'react-native-svg';
import { espaco, raio, alvo } from '../theme';
import { useEstilos, useTema } from '../theme/useTema';
import haptics from '../services/haptics';

/**
 * Gráficos do dashboard, desenhados com o tema ativo.
 *
 * - Largura medida pelo próprio contêiner (onLayout): o gráfico ocupa o
 *   espaço disponível e nunca causa rolagem horizontal.
 * - Rótulos de eixo são <Text> do React Native (seguem tema e fonte) e são
 *   espaçados automaticamente para não se sobreporem em telas pequenas.
 * - Interação: tocar num ponto, coluna, barra ou item de legenda mostra o
 *   valor exato no quadro de detalhe (anunciado pelo leitor de tela) e dá
 *   um toque háptico de seleção.
 * - Os componentes não calculam nada de negócio: recebem séries prontas de
 *   utils/financeiro.js.
 */

const ALTURA_PLOT = 160;
const LARGURA_EIXO_Y = 64;
const LARGURA_ROTULO_X = 48;
const MAX_ESCALA_FONTE = 1.3;

function useLarguraMedida() {
  const [largura, setLargura] = useState(0);
  const aoMedir = (e) => {
    const nova = Math.floor(e.nativeEvent.layout.width);
    if (nova !== largura) setLargura(nova);
  };
  return [largura, aoMedir];
}

/** Teto "redondo" para o eixo Y (1, 2, 2,5, 5 × 10^n). */
export function tetoRedondo(valor) {
  if (!(valor > 0)) return 1;
  const potencia = 10 ** Math.floor(Math.log10(valor));
  const passo = [1, 2, 2.5, 5, 10].find((m) => m * potencia >= valor);
  return passo * potencia;
}

/** Índices de rótulos do eixo X que cabem sem sobreposição. */
function indicesVisiveis(total, larguraPlot) {
  const cabem = Math.max(2, Math.floor(larguraPlot / LARGURA_ROTULO_X));
  if (total <= cabem) return new Set([...Array(total).keys()]);
  const passo = Math.ceil((total - 1) / (cabem - 1));
  const indices = new Set();
  for (let i = total - 1; i >= 0; i -= passo) indices.add(i); // ancora no mais recente
  return indices;
}

function Detalhe({ texto }) {
  const estilos = useEstilos(criarEstilos);
  return (
    <Text style={estilos.detalhe} accessibilityLiveRegion="polite">
      {texto}
    </Text>
  );
}

function EixoX({ grupos, larguraPlot, deslocamento }) {
  const estilos = useEstilos(criarEstilos);
  const visiveis = indicesVisiveis(grupos.length, larguraPlot);
  const passoX = larguraPlot / grupos.length;
  return (
    <View style={[estilos.eixoX, { marginLeft: deslocamento, width: larguraPlot }]} importantForAccessibility="no-hide-descendants">
      {grupos.map((g, i) => {
        if (!visiveis.has(i)) return null;
        const centro = passoX * i + passoX / 2;
        const esquerda = Math.min(Math.max(centro - LARGURA_ROTULO_X / 2, 0), larguraPlot - LARGURA_ROTULO_X);
        return (
          <Text key={g.chave} style={[estilos.rotuloX, { left: esquerda }]} maxFontSizeMultiplier={MAX_ESCALA_FONTE} numberOfLines={1}>
            {g.rotulo}
          </Text>
        );
      })}
    </View>
  );
}

function EixoY({ maximo, formatarEixo }) {
  const estilos = useEstilos(criarEstilos);
  return (
    <View style={estilos.eixoY} importantForAccessibility="no-hide-descendants">
      {[maximo, maximo / 2, 0].map((v, i) => (
        <Text key={i} style={[estilos.rotuloY, { top: (ALTURA_PLOT * i) / 2 - 8 }]} maxFontSizeMultiplier={MAX_ESCALA_FONTE} numberOfLines={1}>
          {formatarEixo(v)}
        </Text>
      ))}
    </View>
  );
}

/** Colunas transparentes sobre o plot, uma por grupo, para seleção por toque. */
function AlvosDeToque({ grupos, larguraPlot, aoSelecionar, rotuloDoGrupo }) {
  const estilos = useEstilos(criarEstilos);
  const passoX = larguraPlot / grupos.length;
  return (
    <View style={[estilos.alvos, { width: larguraPlot }]}>
      {grupos.map((g, i) => (
        <Pressable
          key={g.chave}
          onPress={() => aoSelecionar(i)}
          accessibilityRole="button"
          accessibilityLabel={rotuloDoGrupo(g)}
          style={{ width: passoX, height: ALTURA_PLOT }}
        />
      ))}
    </View>
  );
}

/**
 * Evolução de um valor ao longo do tempo (linha com área preenchida).
 */
export function GraficoArea({ grupos, formatarValor, formatarEixo, rotuloAcessivel, instrucao }) {
  const { cores } = useTema();
  const estilos = useEstilos(criarEstilos);
  const [largura, aoMedir] = useLarguraMedida();
  const [selecionado, setSelecionado] = useState(null);

  const larguraPlot = Math.max(largura - LARGURA_EIXO_Y, 0);
  const maximo = tetoRedondo(Math.max(...grupos.map((g) => g.valor), 0));
  const passoX = grupos.length ? larguraPlot / grupos.length : 0;
  const pontos = grupos.map((g, i) => ({
    x: passoX * i + passoX / 2,
    y: ALTURA_PLOT - (g.valor / maximo) * ALTURA_PLOT,
  }));
  const linha = pontos.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const area = pontos.length
    ? `${linha} L${pontos[pontos.length - 1].x.toFixed(1)},${ALTURA_PLOT} L${pontos[0].x.toFixed(1)},${ALTURA_PLOT} Z`
    : '';

  const selecionar = (i) => {
    haptics.selection();
    setSelecionado(i);
  };
  const grupoSel = selecionado != null ? grupos[selecionado] : null;

  return (
    <View onLayout={aoMedir} accessibilityLabel={rotuloAcessivel}>
      {largura > 0 && (
        <>
          <View style={estilos.plotLinha}>
            <EixoY maximo={maximo} formatarEixo={formatarEixo} />
            <View>
              <Svg width={larguraPlot} height={ALTURA_PLOT}>
                {[0, 0.5, 1].map((f) => (
                  <Line key={f} x1={0} x2={larguraPlot} y1={ALTURA_PLOT * f} y2={ALTURA_PLOT * f} stroke={cores.borda} strokeWidth={1} />
                ))}
                <Path d={area} fill={cores.primaria} fillOpacity={0.18} />
                <Path d={linha} stroke={cores.primaria} strokeWidth={2.5} fill="none" strokeLinejoin="round" />
                {pontos.map((p, i) =>
                  grupos[i].valor > 0 || i === selecionado ? (
                    <Circle
                      key={grupos[i].chave}
                      cx={p.x}
                      cy={p.y}
                      r={i === selecionado ? 6 : 3.5}
                      fill={i === selecionado ? cores.primaria : cores.papel}
                      stroke={cores.primaria}
                      strokeWidth={2}
                    />
                  ) : null
                )}
                {grupoSel && (
                  <Line x1={pontos[selecionado].x} x2={pontos[selecionado].x} y1={0} y2={ALTURA_PLOT} stroke={cores.bordaForte} strokeDasharray="4 4" />
                )}
              </Svg>
              <AlvosDeToque
                grupos={grupos}
                larguraPlot={larguraPlot}
                aoSelecionar={selecionar}
                rotuloDoGrupo={(g) => `${g.rotuloLongo}: ${formatarValor(g.valor)}`}
              />
            </View>
          </View>
          <EixoX grupos={grupos} larguraPlot={larguraPlot} deslocamento={LARGURA_EIXO_Y} />
        </>
      )}
      <Detalhe texto={grupoSel ? `${grupoSel.rotuloLongo}: ${formatarValor(grupoSel.valor)}` : instrucao} />
    </View>
  );
}

/**
 * Contagens ao longo do tempo em colunas verticais (feitas com View).
 */
export function GraficoColunas({ grupos, formatarValor, rotuloAcessivel, instrucao }) {
  const { cores } = useTema();
  const estilos = useEstilos(criarEstilos);
  const [largura, aoMedir] = useLarguraMedida();
  const [selecionado, setSelecionado] = useState(null);

  const larguraPlot = Math.max(largura - LARGURA_EIXO_Y, 0);
  const maximo = Math.max(1, ...grupos.map((g) => g.valor));
  const passoX = grupos.length ? larguraPlot / grupos.length : 0;
  const larguraColuna = Math.max(2, Math.min(28, passoX * 0.6));
  const grupoSel = selecionado != null ? grupos[selecionado] : null;

  return (
    <View onLayout={aoMedir} accessibilityLabel={rotuloAcessivel}>
      {largura > 0 && (
        <>
          <View style={estilos.plotLinha}>
            <EixoY maximo={maximo} formatarEixo={(v) => (Number.isInteger(v) ? String(v) : '')} />
            <View style={[estilos.plotColunas, { width: larguraPlot, borderBottomColor: cores.borda }]}>
              {grupos.map((g, i) => (
                <Pressable
                  key={g.chave}
                  onPress={() => {
                    haptics.selection();
                    setSelecionado(i);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`${g.rotuloLongo}: ${formatarValor(g.valor)}`}
                  style={[estilos.colunaAlvo, { width: passoX }]}
                >
                  <View
                    style={{
                      width: larguraColuna,
                      height: (g.valor / maximo) * ALTURA_PLOT,
                      borderTopLeftRadius: raio.sm,
                      borderTopRightRadius: raio.sm,
                      backgroundColor: i === selecionado ? cores.primariaEscura : cores.primaria,
                    }}
                  />
                </Pressable>
              ))}
            </View>
          </View>
          <EixoX grupos={grupos} larguraPlot={larguraPlot} deslocamento={LARGURA_EIXO_Y} />
        </>
      )}
      <Detalhe texto={grupoSel ? `${grupoSel.rotuloLongo}: ${formatarValor(grupoSel.valor)}` : instrucao} />
    </View>
  );
}

/**
 * Comparação entre categorias em barras horizontais: o nome fica acima da
 * barra, então rótulos longos nunca são cortados.
 */
export function GraficoBarras({ itens, formatarValor, detalharItem, rotuloAcessivel }) {
  const { cores } = useTema();
  const estilos = useEstilos(criarEstilos);
  const [selecionado, setSelecionado] = useState(null);
  const maximo = Math.max(...itens.map((i) => i.valor), 0);

  return (
    <View accessibilityLabel={rotuloAcessivel} style={estilos.barras}>
      {itens.map((item, i) => {
        const ativo = i === selecionado;
        const fracao = maximo > 0 ? item.valor / maximo : 0;
        return (
          <Pressable
            key={item.chave}
            onPress={() => {
              haptics.selection();
              setSelecionado(ativo ? null : i);
            }}
            accessibilityRole="button"
            accessibilityLabel={`${item.rotulo}: ${formatarValor(item.valor)}`}
            accessibilityState={{ selected: ativo }}
            style={({ pressed }) => [estilos.barraLinha, (pressed || ativo) && estilos.barraLinhaAtiva]}
          >
            <View style={estilos.barraTopo}>
              <Text style={estilos.barraNome} numberOfLines={2}>{item.rotulo}</Text>
              <Text style={estilos.barraValor}>{formatarValor(item.valor)}</Text>
            </View>
            <View style={estilos.barraTrilho}>
              <View
                style={{
                  width: `${Math.max(fracao * 100, item.valor > 0 ? 2 : 0)}%`,
                  height: '100%',
                  borderRadius: raio.pilula,
                  backgroundColor: ativo ? cores.primariaEscura : cores.primaria,
                }}
              />
            </View>
            {ativo && !!detalharItem && <Text style={estilos.detalhe}>{detalharItem(item)}</Text>}
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * Participação de cada parte no total (rosca), com legenda interativa.
 * A legenda sempre lista todas as categorias, inclusive as zeradas.
 */
export function GraficoRosca({ fatias, formatarValor, rotuloCentral, detalharFatia, rotuloAcessivel }) {
  const estilos = useEstilos(criarEstilos);
  const { cores } = useTema();
  const [selecionada, setSelecionada] = useState(null);

  const tamanho = 168;
  const espessura = 26;
  const r = (tamanho - espessura) / 2;
  const circunferencia = 2 * Math.PI * r;
  const total = fatias.reduce((t, f) => t + f.valor, 0);

  const comprimentos = fatias.map((f) => (total > 0 ? (f.valor / total) * circunferencia : 0));
  const arcos = fatias.map((f, i) => ({
    ...f,
    indice: i,
    comprimento: comprimentos[i],
    inicio: comprimentos.slice(0, i).reduce((t, c) => t + c, 0),
  }));

  return (
    <View accessibilityLabel={rotuloAcessivel}>
      <View style={estilos.roscaCentro}>
        <Svg width={tamanho} height={tamanho}>
          <G rotation={-90} origin={`${tamanho / 2}, ${tamanho / 2}`}>
            <Circle cx={tamanho / 2} cy={tamanho / 2} r={r} stroke={cores.borda} strokeWidth={espessura} fill="none" />
            {arcos.map((a) =>
              a.comprimento > 0 ? (
                <Circle
                  key={a.chave}
                  cx={tamanho / 2}
                  cy={tamanho / 2}
                  r={r}
                  stroke={a.cor}
                  strokeWidth={selecionada === a.indice ? espessura + 6 : espessura}
                  strokeOpacity={selecionada == null || selecionada === a.indice ? 1 : 0.35}
                  strokeDasharray={`${a.comprimento} ${circunferencia - a.comprimento}`}
                  strokeDashoffset={-a.inicio}
                  fill="none"
                />
              ) : null
            )}
          </G>
        </Svg>
        <View style={estilos.roscaRotulo} pointerEvents="none">
          <Text style={estilos.roscaTotal} maxFontSizeMultiplier={MAX_ESCALA_FONTE} numberOfLines={1} adjustsFontSizeToFit>
            {rotuloCentral.valor}
          </Text>
          <Text style={estilos.roscaApoio} maxFontSizeMultiplier={MAX_ESCALA_FONTE}>{rotuloCentral.texto}</Text>
        </View>
      </View>

      <View style={estilos.legenda}>
        {fatias.map((f, i) => {
          const ativa = selecionada === i;
          return (
            <Pressable
              key={f.chave}
              onPress={() => {
                haptics.selection();
                setSelecionada(ativa ? null : i);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: ativa }}
              accessibilityLabel={`${f.rotulo}: ${detalharFatia(f, total)}`}
              style={({ pressed }) => [estilos.legendaItem, (pressed || ativa) && estilos.barraLinhaAtiva]}
            >
              <View style={[estilos.amostra, { backgroundColor: f.cor }]} />
              <View style={estilos.legendaTextos}>
                <Text style={estilos.legendaNome}>{f.rotulo}</Text>
                <Text style={estilos.legendaApoio}>{detalharFatia(f, total)}</Text>
              </View>
              <Text style={estilos.legendaValor}>{formatarValor(f.valor)}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const criarEstilos = ({ cores, tipografia }) => ({
  plotLinha: { flexDirection: 'row' },
  eixoY: { width: LARGURA_EIXO_Y, height: ALTURA_PLOT },
  rotuloY: { ...tipografia.micro, position: 'absolute', right: espaco.sm, textAlign: 'right' },
  eixoX: { height: 22, marginTop: espaco.xs },
  rotuloX: { ...tipografia.micro, position: 'absolute', width: LARGURA_ROTULO_X, textAlign: 'center' },
  alvos: { position: 'absolute', top: 0, left: 0, height: ALTURA_PLOT, flexDirection: 'row' },
  plotColunas: { height: ALTURA_PLOT, flexDirection: 'row', alignItems: 'flex-end', borderBottomWidth: 1 },
  colunaAlvo: { height: ALTURA_PLOT, alignItems: 'center', justifyContent: 'flex-end' },
  detalhe: { ...tipografia.apoio, marginTop: espaco.sm },

  barras: { gap: espaco.xs },
  barraLinha: { paddingVertical: espaco.sm, paddingHorizontal: espaco.xs, borderRadius: raio.md, minHeight: alvo.minimo, gap: espaco.xs },
  barraLinhaAtiva: { backgroundColor: cores.primariaClara },
  barraTopo: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: espaco.sm },
  barraNome: { ...tipografia.corpoForte, flexShrink: 1 },
  barraValor: { ...tipografia.corpoForte },
  barraTrilho: { height: 12, borderRadius: raio.pilula, backgroundColor: cores.fundo, overflow: 'hidden' },

  roscaCentro: { alignItems: 'center', justifyContent: 'center', marginBottom: espaco.md },
  roscaRotulo: { position: 'absolute', alignItems: 'center', width: 104 },
  roscaTotal: { ...tipografia.secao, textAlign: 'center' },
  roscaApoio: { ...tipografia.micro, textAlign: 'center' },
  legenda: { gap: espaco.xs },
  legendaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco.md,
    minHeight: alvo.minimo,
    paddingVertical: espaco.xs,
    paddingHorizontal: espaco.xs,
    borderRadius: raio.md,
  },
  amostra: { width: 14, height: 14, borderRadius: 4 },
  legendaTextos: { flex: 1 },
  legendaNome: { ...tipografia.corpoForte },
  legendaApoio: { ...tipografia.apoio },
  legendaValor: { ...tipografia.corpoForte },
});
