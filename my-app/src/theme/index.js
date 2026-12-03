/**
 * Tokens de design do EduPlataforma Mobile.
 *
 * Todas as combinações de cor usadas para texto foram verificadas contra o
 * mínimo de contraste da WCAG 2.1 AA (4.5:1 para texto normal, 3:1 para
 * texto grande e para bordas de componentes interativos), nos dois temas.
 *
 * COMO USAR O TEMA NOS COMPONENTES
 *
 * Cores e tipografia mudam com o tema, então não podem ser lidas de uma
 * constante no carregamento do módulo. Use os hooks de `./useTema`:
 *
 *   const criarEstilos = ({ cores, tipografia }) => ({ ... });
 *   function MinhaTela() {
 *     const estilos = useEstilos(criarEstilos);   // StyleSheet do tema ativo
 *     const { cores, tipografia } = useTema();    // tokens para uso inline
 *   }
 *
 * Os exports `cores`, `tipografia` e `sombra` continuam existindo e apontam
 * para o tema claro, apenas por compatibilidade (testes e código legado).
 * Componentes não devem usá-los para estilizar a interface.
 */

export const coresClaro = {
  // Base
  tinta: '#16243F',           // texto principal — 15.5:1 sobre papel
  textoSecundario: '#4C5B73', // 6.9:1 sobre papel
  papel: '#FFFFFF',
  fundo: '#EDF0F7',
  borda: '#C9D2E3',
  bordaForte: '#8493AE',

  // Marca
  primaria: '#2F4BA8',       // 7.8:1 sobre papel
  primariaEscura: '#22377D',
  primariaClara: '#E4E9F8',  // fundo de realce
  acento: '#8A5A00',         // 5.9:1 sobre papel
  acentoClaro: '#FBF0DC',

  // Texto sobre superfícies preenchidas (botão primário, chip ativo, aviso)
  sobrePrimaria: '#FFFFFF',
  // Texto sobre primariaClara (etiqueta informativa)
  realceTexto: '#22377D',

  // Semânticas
  sucesso: '#146C43',
  sucessoClaro: '#E3F2E9',
  erro: '#B3261E',
  erroClaro: '#FBE8E7',
  erroPressionado: '#F3D3D1',
  aviso: '#8A5A00',
  avisoClaro: '#FBF0DC',

  // Estados
  desabilitado: '#9AA6BC',
  sobreposicao: 'rgba(22, 36, 63, 0.45)',
  sombra: '#16243F',
};

export const coresEscuro = {
  // Base
  tinta: '#F1F5F9',           // 13.4:1 sobre papel
  textoSecundario: '#94A3B8', // 5.7:1 sobre papel
  papel: '#1E293B',           // superfície de cartões e modais
  fundo: '#0F172A',           // fundo geral
  borda: '#334155',           // divisores
  bordaForte: '#71819A',      // contorno de campos — 3.6:1 sobre papel

  // Marca
  primaria: '#60A5FA',       // 5.8:1 sobre papel
  primariaEscura: '#3B82F6',
  primariaClara: '#172554',  // fundo de realce
  acento: '#F59E0B',         // 6.8:1 sobre papel
  acentoClaro: '#78350F',

  sobrePrimaria: '#0F172A',
  realceTexto: '#BFDBFE',

  // Semânticas
  sucesso: '#4ADE80',
  sucessoClaro: '#14532D',
  erro: '#F87171',
  erroClaro: '#450A0A',
  erroPressionado: '#7F1D1D',
  aviso: '#FBBF24',
  avisoClaro: '#78350F',

  // Estados
  desabilitado: '#64748B',
  sobreposicao: 'rgba(0, 0, 0, 0.70)',
  sombra: '#000000',
};

export const TEMAS = ['claro', 'escuro'];

/**
 * Retorna o mapa de cores de acordo com o tema selecionado.
 */
export function obterCores(tema = 'claro') {
  return tema === 'escuro' ? coresEscuro : coresClaro;
}

export const espaco = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
};

export const raio = {
  sm: 6,
  md: 10,
  lg: 16,
  pilula: 999,
};

/**
 * Escala tipográfica. A família, os tamanhos e os pesos são fixos; apenas a
 * cor vem do tema. Os tamanhos são o piso: o app respeita o ajuste de
 * tamanho de fonte do sistema operacional (allowFontScaling fica ligado,
 * que é o padrão do React Native).
 */
export function criarTipografia(c) {
  return {
    titulo: { fontSize: 26, fontWeight: '700', color: c.tinta, letterSpacing: -0.4 },
    secao: { fontSize: 19, fontWeight: '700', color: c.tinta, letterSpacing: -0.2 },
    corpo: { fontSize: 16, fontWeight: '400', color: c.tinta, lineHeight: 23 },
    corpoForte: { fontSize: 16, fontWeight: '600', color: c.tinta },
    apoio: { fontSize: 14, fontWeight: '400', color: c.textoSecundario, lineHeight: 20 },
    micro: { fontSize: 12, fontWeight: '600', color: c.textoSecundario },
    numero: { fontSize: 30, fontWeight: '700', color: c.tinta, letterSpacing: -1 },
  };
}

/**
 * Alvos de toque — Lei de Fitts.
 * 48dp é o mínimo recomendado pelo Material Design e pelas diretrizes de
 * acessibilidade do Android; a Apple recomenda 44pt. Usamos 48 como piso.
 */
export const alvo = {
  minimo: 48,
  confortavel: 56,
  espacamentoEntreAlvos: 8,
};

export function criarSombra(c) {
  return {
    shadowColor: c.sombra,
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  };
}

function montarTema(nome, c) {
  return Object.freeze({
    nome,
    escuro: nome === 'escuro',
    cores: c,
    tipografia: criarTipografia(c),
    sombra: criarSombra(c),
    espaco,
    raio,
    alvo,
  });
}

const temas = {
  claro: montarTema('claro', coresClaro),
  escuro: montarTema('escuro', coresEscuro),
};

/**
 * Objeto completo do tema (cores, tipografia, sombra e medidas). Os objetos
 * são criados uma única vez, então a identidade é estável entre renderizações.
 */
export function obterTema(nome = 'claro') {
  return nome === 'escuro' ? temas.escuro : temas.claro;
}

// Compatibilidade regressiva: valores do tema claro.
export const cores = coresClaro;
export const tipografia = temas.claro.tipografia;
export const sombra = temas.claro.sombra;

export default { cores, espaco, raio, tipografia, alvo, sombra };
