/**
 * Cálculos do dashboard financeiro — funções puras, sem React.
 *
 * ORIGEM DOS DADOS
 * Tudo é derivado das coleções que já existem no DadosContext
 * (`pagamentos`, `assinaturas`, `planos`). Nada é gerado ou estimado: um
 * gráfico sem registros no período mostra um estado vazio, não valores
 * simulados.
 *
 * MODELO DE PAGAMENTO
 *   { id, assinaturaId, valor, data, status, dataPagamento? }
 *   - `data` é o vencimento do lançamento.
 *   - `dataPagamento` é gravada quando o pagamento é registrado no app.
 *     Registros antigos não a possuem; para eles usa-se o vencimento.
 *
 * SITUAÇÃO DE UM PAGAMENTO (classificarPagamento)
 *   pago       status "Pago"
 *   cancelado  status "Cancelado" (não existe nos dados de exemplo, mas é tratado)
 *   atrasado   status "Atrasado", ou não pago com vencimento anterior a hoje
 *   pendente   não pago com vencimento hoje ou no futuro (a vencer)
 *
 * DATA DE REFERÊNCIA (usada pelos filtros de período)
 *   pago → data do pagamento (ou vencimento, se ela não foi registrada);
 *   demais situações → vencimento.
 *
 * REGRAS DOS INDICADORES
 *   Receita (total, do mês, do período): soma apenas pagamentos PAGOS. Pendentes,
 *   atrasados e cancelados nunca entram em receita, e o valor do plano
 *   (contratado) não é tratado como receita.
 *   Inadimplência: valor atrasado ÷ (valor pago + valor atrasado) no período.
 *   Pendentes a vencer e cancelados ficam fora da conta, porque ainda não
 *   eram exigíveis ou deixaram de ser. Sem nada exigível, a taxa é null
 *   (não calculável), e não 0%.
 *   Cada pagamento é contado uma única vez (deduplicação por id).
 */

export const SITUACOES = ['pago', 'pendente', 'atrasado', 'cancelado'];

export const ROTULOS_SITUACAO = {
  pago: 'Aprovados',
  pendente: 'Pendentes',
  atrasado: 'Atrasados',
  cancelado: 'Cancelados',
};

export const PERIODOS = {
  '7d': { granularidade: 'dia', quantidade: 7, rotulo: 'Últimos 7 dias', curto: '7 dias' },
  '30d': { granularidade: 'dia', quantidade: 30, rotulo: 'Últimos 30 dias', curto: '30 dias' },
  '6m': { granularidade: 'mes', quantidade: 6, rotulo: 'Últimos 6 meses', curto: '6 meses' },
  '12m': { granularidade: 'mes', quantidade: 12, rotulo: 'Últimos 12 meses', curto: '12 meses' },
};

export const PERIODO_PADRAO = '12m';

const MESES_ABREV = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MESES = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];

// ---------------------------------------------------------------------------
// Datas (sempre no fuso local, sem horário)
// ---------------------------------------------------------------------------

const ISO_CURTA = /^(\d{4})-(\d{2})-(\d{2})/;
const dois = (n) => String(n).padStart(2, '0');

/** 'AAAA-MM-DD' → Date local à meia-noite; null se inválida. */
export function paraData(valor) {
  if (typeof valor !== 'string') return null;
  const m = ISO_CURTA.exec(valor.trim());
  if (!m) return null;
  const [ano, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const data = new Date(ano, mes - 1, dia);
  if (data.getFullYear() !== ano || data.getMonth() !== mes - 1 || data.getDate() !== dia) return null;
  return data;
}

export function paraIso(data) {
  return `${data.getFullYear()}-${dois(data.getMonth() + 1)}-${dois(data.getDate())}`;
}

export function hojeIso(agora = new Date()) {
  return paraIso(agora);
}

const inicioDoDia = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const somarDias = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const inicioDoMes = (d, deslocamento = 0) => new Date(d.getFullYear(), d.getMonth() + deslocamento, 1);

export const formatarDiaCurto = (d) => `${dois(d.getDate())}/${dois(d.getMonth() + 1)}`;
export const formatarDataBr = (d) => `${formatarDiaCurto(d)}/${d.getFullYear()}`;
export const formatarMesCurto = (d) => `${MESES_ABREV[d.getMonth()]}/${String(d.getFullYear()).slice(2)}`;
export const formatarMesLongo = (d) => `${MESES[d.getMonth()]} de ${d.getFullYear()}`;

const contido = (data, { inicio, fim }) => !!data && data >= inicio && data <= fim;

/**
 * Janela do período escolhido, terminando hoje, e seus agrupamentos
 * (um por dia nos filtros de dias, um por mês nos filtros de meses).
 */
export function intervaloDoPeriodo(chave = PERIODO_PADRAO, agora = new Date()) {
  const def = PERIODOS[chave] || PERIODOS[PERIODO_PADRAO];
  const fim = inicioDoDia(agora);
  const grupos = [];
  let inicio;

  if (def.granularidade === 'dia') {
    inicio = somarDias(fim, -(def.quantidade - 1));
    for (let i = 0; i < def.quantidade; i += 1) {
      const dia = somarDias(inicio, i);
      grupos.push({
        chave: paraIso(dia),
        inicio: dia,
        fim: dia,
        rotulo: formatarDiaCurto(dia),
        rotuloLongo: formatarDataBr(dia),
      });
    }
  } else {
    inicio = inicioDoMes(fim, -(def.quantidade - 1));
    for (let i = 0; i < def.quantidade; i += 1) {
      const mes = inicioDoMes(inicio, i);
      const ultimoDia = somarDias(inicioDoMes(mes, 1), -1);
      grupos.push({
        chave: paraIso(mes).slice(0, 7),
        inicio: mes,
        fim: ultimoDia < fim ? ultimoDia : fim,
        rotulo: formatarMesCurto(mes),
        rotuloLongo: formatarMesLongo(mes),
      });
    }
  }

  return {
    chave: PERIODOS[chave] ? chave : PERIODO_PADRAO,
    granularidade: def.granularidade,
    rotulo: def.rotulo,
    inicio,
    fim,
    grupos,
    descricao: `${formatarDataBr(inicio)} a ${formatarDataBr(fim)}`,
  };
}

/** Janela de mesmo tamanho imediatamente anterior, para comparação. */
export function intervaloAnterior(intervalo) {
  const def = PERIODOS[intervalo.chave];
  const fim = somarDias(intervalo.inicio, -1);
  const inicio = def.granularidade === 'dia'
    ? somarDias(intervalo.inicio, -def.quantidade)
    : inicioDoMes(intervalo.inicio, -def.quantidade);
  return { inicio, fim, descricao: `${formatarDataBr(inicio)} a ${formatarDataBr(fim)}` };
}

// ---------------------------------------------------------------------------
// Pagamentos
// ---------------------------------------------------------------------------

export function classificarPagamento(pagamento, agora = new Date()) {
  const status = String(pagamento?.status ?? '').trim().toLowerCase();
  if (status === 'pago') return 'pago';
  if (status === 'cancelado') return 'cancelado';
  if (status === 'atrasado') return 'atrasado';
  const vencimento = paraData(pagamento?.data);
  return vencimento && vencimento < inicioDoDia(agora) ? 'atrasado' : 'pendente';
}

/**
 * Normaliza a lista: remove duplicados (mesmo id), descarta valores
 * inválidos e anota situação e data de referência de cada pagamento.
 */
export function normalizarPagamentos(pagamentos = [], agora = new Date()) {
  const vistos = new Set();
  const resultado = [];
  for (const p of Array.isArray(pagamentos) ? pagamentos : []) {
    if (!p || (p.id != null && vistos.has(p.id))) continue;
    if (p.id != null) vistos.add(p.id);
    const valor = Number(p.valor);
    if (!Number.isFinite(valor) || valor < 0) continue;
    const situacao = classificarPagamento(p, agora);
    const dataReferencia = situacao === 'pago'
      ? paraData(p.dataPagamento) || paraData(p.data)
      : paraData(p.data);
    resultado.push({ id: p.id, assinaturaId: p.assinaturaId, valor, situacao, dataReferencia });
  }
  return resultado;
}

const somar = (lista) => lista.reduce((t, p) => t + p.valor, 0);
const arredondar = (v) => Math.round(v * 100) / 100;

function receitaEm(normalizados, janela) {
  return arredondar(somar(normalizados.filter((p) => p.situacao === 'pago' && contido(p.dataReferencia, janela))));
}

export function serieReceita(normalizados, intervalo) {
  return intervalo.grupos.map((g) => ({ ...g, valor: receitaEm(normalizados, g) }));
}

export function distribuicaoPorSituacao(normalizados, intervalo) {
  const doPeriodo = normalizados.filter((p) => contido(p.dataReferencia, intervalo));
  return SITUACOES.map((situacao) => {
    const itens = doPeriodo.filter((p) => p.situacao === situacao);
    return {
      situacao,
      rotulo: ROTULOS_SITUACAO[situacao],
      quantidade: itens.length,
      valor: arredondar(somar(itens)),
    };
  });
}

/**
 * Receita recebida por plano (pagamento → assinatura → plano). Planos sem
 * receita aparecem com zero, para a comparação ficar completa. Pagamentos
 * cuja assinatura ou plano não existe mais ficam em "Plano não identificado".
 */
export function receitaPorPlano(normalizados, assinaturas = [], planos = [], intervalo) {
  const planoDaAssinatura = new Map(assinaturas.map((a) => [a.id, a.planoId]));
  const idsPlanos = new Set(planos.map((p) => p.id));
  const acumulado = new Map();

  for (const p of normalizados) {
    if (p.situacao !== 'pago' || !contido(p.dataReferencia, intervalo)) continue;
    const planoId = planoDaAssinatura.get(p.assinaturaId);
    const chave = idsPlanos.has(planoId) ? planoId : 'sem-plano';
    const atual = acumulado.get(chave) || { valor: 0, quantidade: 0 };
    acumulado.set(chave, { valor: atual.valor + p.valor, quantidade: atual.quantidade + 1 });
  }

  const linhas = planos.map((plano) => ({
    planoId: plano.id,
    nome: plano.nome,
    valor: arredondar(acumulado.get(plano.id)?.valor ?? 0),
    quantidade: acumulado.get(plano.id)?.quantidade ?? 0,
  }));
  if (acumulado.has('sem-plano')) {
    const s = acumulado.get('sem-plano');
    linhas.push({ planoId: 'sem-plano', nome: 'Plano não identificado', valor: arredondar(s.valor), quantidade: s.quantidade });
  }

  const total = linhas.reduce((t, l) => t + l.valor, 0);
  return linhas
    .map((l) => ({ ...l, participacao: total > 0 ? l.valor / total : 0 }))
    .sort((a, b) => b.valor - a.valor);
}

/**
 * Novas assinaturas por agrupamento, pela data de início. O modelo não
 * guarda a data de cancelamento, então não dá para reconstruir quantas
 * estavam ativas em cada mês; só as entradas são mostradas.
 */
export function serieNovasAssinaturas(assinaturas = [], intervalo) {
  const inicios = assinaturas.map((a) => paraData(a.inicio)).filter(Boolean);
  return intervalo.grupos.map((g) => ({
    ...g,
    valor: inicios.filter((d) => contido(d, g)).length,
  }));
}

/**
 * Monta tudo o que o dashboard exibe a partir dos dados do contexto.
 */
export function montarDashboard({ pagamentos = [], assinaturas = [], planos = [] } = {}, chavePeriodo = PERIODO_PADRAO, agora = new Date()) {
  const intervalo = intervaloDoPeriodo(chavePeriodo, agora);
  const anterior = intervaloAnterior(intervalo);
  const normalizados = normalizarPagamentos(pagamentos, agora);
  const mesAtual = { inicio: inicioDoMes(inicioDoDia(agora)), fim: inicioDoDia(agora) };

  const distribuicao = distribuicaoPorSituacao(normalizados, intervalo);
  const porSituacao = Object.fromEntries(distribuicao.map((d) => [d.situacao, d]));
  const exigivel = porSituacao.pago.valor + porSituacao.atrasado.valor;

  const receitaPeriodo = receitaEm(normalizados, intervalo);
  const receitaPeriodoAnterior = receitaEm(normalizados, anterior);
  const novasAssinaturas = serieNovasAssinaturas(assinaturas, intervalo);

  return {
    intervalo,
    anterior,
    indicadores: {
      receitaTotal: arredondar(somar(normalizados.filter((p) => p.situacao === 'pago'))),
      receitaMesAtual: receitaEm(normalizados, mesAtual),
      mesAtual: formatarMesLongo(mesAtual.inicio),
      receitaPeriodo,
      receitaPeriodoAnterior,
      variacaoReceita: receitaPeriodoAnterior > 0
        ? (receitaPeriodo - receitaPeriodoAnterior) / receitaPeriodoAnterior
        : null,
      aprovados: porSituacao.pago,
      pendentes: porSituacao.pendente,
      atrasados: porSituacao.atrasado,
      cancelados: porSituacao.cancelado,
      taxaInadimplencia: exigivel > 0 ? porSituacao.atrasado.valor / exigivel : null,
      assinaturasAtivas: assinaturas.filter((a) => a.ativa).length,
      novasAssinaturasPeriodo: novasAssinaturas.reduce((t, g) => t + g.valor, 0),
    },
    serieReceita: serieReceita(normalizados, intervalo),
    distribuicao,
    receitaPorPlano: receitaPorPlano(normalizados, assinaturas, planos, intervalo),
    novasAssinaturas,
    totalPagamentosPeriodo: distribuicao.reduce((t, d) => t + d.quantidade, 0),
  };
}

/** Moeda abreviada para eixos de gráfico: "R$ 480", "R$ 1,2 mil", "R$ 3,4 mi". */
export function formatarMoedaCompacta(valor) {
  const v = Number(valor) || 0;
  const fmt = (n) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  if (Math.abs(v) >= 1e6) return `R$ ${fmt(v / 1e6)} mi`;
  if (Math.abs(v) >= 1e3) return `R$ ${fmt(v / 1e3)} mil`;
  return `R$ ${fmt(Math.round(v))}`;
}

export function formatarPercentual(fracao, casas = 1) {
  if (fracao == null || !Number.isFinite(fracao)) return '—';
  return `${(fracao * 100).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })}%`;
}
