import {
  classificarPagamento,
  normalizarPagamentos,
  intervaloDoPeriodo,
  intervaloAnterior,
  serieReceita,
  distribuicaoPorSituacao,
  receitaPorPlano,
  serieNovasAssinaturas,
  montarDashboard,
  paraData,
  hojeIso,
  formatarMoedaCompacta,
  formatarPercentual,
} from '../utils/financeiro';
import { pagamentosIniciais, assinaturasIniciais, planosIniciais } from '../data/seed';
import { tetoRedondo } from '../components/Graficos';

// "Hoje" fixo: quarta-feira, 02/12/2026.
const HOJE = new Date(2026, 11, 2, 15, 30);

const planos = [
  { id: 'pln-1', nome: 'Mensal', valor: 49.9 },
  { id: 'pln-2', nome: 'Anual', valor: 479 },
];
const assinaturas = [
  { id: 'ass-1', planoId: 'pln-1', ativa: true, inicio: '2026-11-20' },
  { id: 'ass-2', planoId: 'pln-2', ativa: true, inicio: '2026-06-10' },
  { id: 'ass-3', planoId: 'pln-1', ativa: false, inicio: '2025-08-01' },
];
const pagamentos = [
  { id: 'p1', assinaturaId: 'ass-1', valor: 50, data: '2026-11-30', status: 'Pago' },
  { id: 'p2', assinaturaId: 'ass-2', valor: 400, data: '2026-06-10', status: 'Pago', dataPagamento: '2026-07-05' },
  { id: 'p3', assinaturaId: 'ass-1', valor: 50, data: '2026-11-25', status: 'Pendente' }, // vencido → atrasado
  { id: 'p4', assinaturaId: 'ass-1', valor: 50, data: '2026-12-10', status: 'Pendente' }, // a vencer
  { id: 'p5', assinaturaId: 'ass-2', valor: 30, data: '2026-11-28', status: 'Cancelado' },
  { id: 'p6', assinaturaId: 'inexistente', valor: 20, data: '2026-12-01', status: 'Pago' },
];

describe('Situação de um pagamento', () => {
  it('separa pago, cancelado, atrasado (vencido) e pendente (a vencer)', () => {
    expect(classificarPagamento({ status: 'Pago', data: '2020-01-01' }, HOJE)).toBe('pago');
    expect(classificarPagamento({ status: 'cancelado', data: '2020-01-01' }, HOJE)).toBe('cancelado');
    expect(classificarPagamento({ status: 'Atrasado', data: '2030-01-01' }, HOJE)).toBe('atrasado');
    expect(classificarPagamento({ status: 'Pendente', data: '2026-12-01' }, HOJE)).toBe('atrasado');
    expect(classificarPagamento({ status: 'Pendente', data: '2026-12-02' }, HOJE)).toBe('pendente');
    expect(classificarPagamento({ status: 'Pendente', data: 'sem data' }, HOJE)).toBe('pendente');
  });

  it('não conta o mesmo pagamento duas vezes e descarta valores inválidos', () => {
    const lista = normalizarPagamentos([
      { id: 'x', valor: 10, data: '2026-12-01', status: 'Pago' },
      { id: 'x', valor: 10, data: '2026-12-01', status: 'Pago' },
      { id: 'y', valor: 'abc', data: '2026-12-01', status: 'Pago' },
      { id: 'z', valor: -5, data: '2026-12-01', status: 'Pago' },
      null,
    ], HOJE);
    expect(lista.map((p) => p.id)).toEqual(['x']);
  });

  it('usa a data do pagamento como referência de receita e o vencimento nos demais casos', () => {
    const [p2, p3] = normalizarPagamentos([pagamentos[1], pagamentos[2]], HOJE);
    expect(hojeIso(p2.dataReferencia)).toBe('2026-07-05');
    expect(hojeIso(p3.dataReferencia)).toBe('2026-11-25');
  });
});

describe('Períodos e agrupamentos', () => {
  it('7 e 30 dias agrupam por dia, terminando hoje', () => {
    const sete = intervaloDoPeriodo('7d', HOJE);
    expect(sete.grupos).toHaveLength(7);
    expect(sete.grupos[0].rotulo).toBe('26/11');
    expect(sete.grupos[6].rotuloLongo).toBe('02/12/2026');
    expect(sete.descricao).toBe('26/11/2026 a 02/12/2026');
    expect(intervaloDoPeriodo('30d', HOJE).grupos).toHaveLength(30);
  });

  it('6 e 12 meses agrupam por mês, com rótulos em português', () => {
    const seis = intervaloDoPeriodo('6m', HOJE);
    expect(seis.grupos.map((g) => g.rotulo)).toEqual(['jul/26', 'ago/26', 'set/26', 'out/26', 'nov/26', 'dez/26']);
    expect(seis.grupos[5].rotuloLongo).toBe('dezembro de 2026');
    const doze = intervaloDoPeriodo('12m', HOJE);
    expect(doze.grupos).toHaveLength(12);
    expect(doze.descricao).toBe('01/01/2026 a 02/12/2026');
  });

  it('o período anterior tem o mesmo tamanho e termina na véspera do atual', () => {
    expect(intervaloAnterior(intervaloDoPeriodo('7d', HOJE)).descricao).toBe('19/11/2026 a 25/11/2026');
    expect(intervaloAnterior(intervaloDoPeriodo('6m', HOJE)).descricao).toBe('01/01/2026 a 30/06/2026');
  });

  it('período desconhecido cai no padrão de 12 meses', () => {
    expect(intervaloDoPeriodo('xyz', HOJE).chave).toBe('12m');
  });
});

describe('Receita, distribuição e planos', () => {
  const normalizados = normalizarPagamentos(pagamentos, HOJE);

  it('a receita soma só aprovados, agrupada por mês ou por dia', () => {
    const porMes = serieReceita(normalizados, intervaloDoPeriodo('6m', HOJE));
    expect(porMes.map((g) => g.valor)).toEqual([400, 0, 0, 0, 50, 20]);

    const porDia = serieReceita(normalizados, intervaloDoPeriodo('7d', HOJE));
    expect(porDia.find((g) => g.chave === '2026-11-30').valor).toBe(50);
    expect(porDia.find((g) => g.chave === '2026-12-01').valor).toBe(20);
    expect(porDia.reduce((t, g) => t + g.valor, 0)).toBe(70); // pendentes e cancelados fora
  });

  it('distribui por situação no período, mantendo as quatro categorias', () => {
    const dist = distribuicaoPorSituacao(normalizados, intervaloDoPeriodo('30d', HOJE));
    expect(dist).toEqual([
      { situacao: 'pago', rotulo: 'Aprovados', quantidade: 2, valor: 70 },
      { situacao: 'pendente', rotulo: 'Pendentes', quantidade: 0, valor: 0 }, // p4 vence depois de hoje
      { situacao: 'atrasado', rotulo: 'Atrasados', quantidade: 1, valor: 50 },
      { situacao: 'cancelado', rotulo: 'Cancelados', quantidade: 1, valor: 30 },
    ]);
  });

  it('soma receita por plano, ordena e separa pagamentos sem plano identificável', () => {
    const linhas = receitaPorPlano(normalizados, assinaturas, planos, intervaloDoPeriodo('12m', HOJE));
    expect(linhas.map((l) => [l.nome, l.valor, l.quantidade])).toEqual([
      ['Anual', 400, 1],
      ['Mensal', 50, 1],
      ['Plano não identificado', 20, 1],
    ]);
    expect(linhas[0].participacao).toBeCloseTo(400 / 470);
  });

  it('conta novas assinaturas pela data de início', () => {
    const serie = serieNovasAssinaturas(assinaturas, intervaloDoPeriodo('6m', HOJE));
    expect(serie.map((g) => g.valor)).toEqual([0, 0, 0, 0, 1, 0]); // jun está fora (jul–dez)
    expect(serieNovasAssinaturas(assinaturas, intervaloDoPeriodo('12m', HOJE)).reduce((t, g) => t + g.valor, 0)).toBe(2);
  });
});

describe('montarDashboard', () => {
  it('os indicadores reagem ao filtro de período', () => {
    const doze = montarDashboard({ pagamentos, assinaturas, planos }, '12m', HOJE).indicadores;
    const sete = montarDashboard({ pagamentos, assinaturas, planos }, '7d', HOJE).indicadores;

    expect(doze.receitaPeriodo).toBe(470);
    expect(sete.receitaPeriodo).toBe(70);
    expect(doze.receitaTotal).toBe(470);
    expect(sete.receitaTotal).toBe(470); // total não depende do período
    expect(sete.receitaMesAtual).toBe(20); // só dezembro até hoje
    expect(sete.mesAtual).toBe('dezembro de 2026');
    // p3 venceu em 25/11: fora da janela de 7 dias (26/11–02/12), dentro da de 30
    expect(sete.atrasados).toMatchObject({ quantidade: 0, valor: 0 });
    expect(sete.taxaInadimplencia).toBe(0);
    const trinta = montarDashboard({ pagamentos, assinaturas, planos }, '30d', HOJE).indicadores;
    expect(trinta.atrasados).toMatchObject({ quantidade: 1, valor: 50 });
    expect(trinta.taxaInadimplencia).toBeCloseTo(50 / (70 + 50));
    expect(sete.assinaturasAtivas).toBe(2);
  });

  it('compara com o período anterior só quando ele teve receita', () => {
    const seis = montarDashboard({ pagamentos, assinaturas, planos }, '6m', HOJE).indicadores;
    expect(seis.receitaPeriodoAnterior).toBe(0);
    expect(seis.variacaoReceita).toBeNull();

    const comAnterior = [...pagamentos, { id: 'p7', assinaturaId: 'ass-2', valor: 235, data: '2026-03-01', status: 'Pago' }];
    const ind = montarDashboard({ pagamentos: comAnterior, assinaturas, planos }, '6m', HOJE).indicadores;
    expect(ind.receitaPeriodoAnterior).toBe(235);
    expect(ind.variacaoReceita).toBeCloseTo((470 - 235) / 235);
  });

  it('com dados vazios, zera tudo e não inventa taxa nem variação', () => {
    const vazio = montarDashboard({}, '30d', HOJE);
    expect(vazio.indicadores).toMatchObject({
      receitaTotal: 0,
      receitaPeriodo: 0,
      receitaMesAtual: 0,
      taxaInadimplencia: null,
      variacaoReceita: null,
      assinaturasAtivas: 0,
      novasAssinaturasPeriodo: 0,
    });
    expect(vazio.serieReceita.every((g) => g.valor === 0)).toBe(true);
    expect(vazio.totalPagamentosPeriodo).toBe(0);
    expect(vazio.receitaPorPlano).toEqual([]);
  });

  it('com os dados de exemplo do app, chega aos valores conferidos à mão', () => {
    const { indicadores: ind } = montarDashboard(
      { pagamentos: pagamentosIniciais, assinaturas: assinaturasIniciais, planos: planosIniciais },
      '12m',
      HOJE
    );
    // pag-1 (49,90, set) e pag-2 (479,00, jan) pagos; pag-3 (49,90) venceu em 01/10 e está pendente
    expect(ind.receitaPeriodo).toBeCloseTo(528.9);
    expect(ind.aprovados.quantidade).toBe(2);
    expect(ind.atrasados).toMatchObject({ quantidade: 1, valor: 49.9 });
    expect(ind.pendentes.quantidade).toBe(0);
    expect(ind.taxaInadimplencia).toBeCloseTo(49.9 / 578.8);
  });
});

describe('Formatação e utilitários', () => {
  it('formata moeda compacta, percentuais e teto do eixo', () => {
    expect(formatarMoedaCompacta(480)).toBe('R$ 480');
    expect(formatarMoedaCompacta(1250)).toBe('R$ 1,3 mil');
    expect(formatarMoedaCompacta(3400000)).toBe('R$ 3,4 mi');
    expect(formatarPercentual(0.0863)).toBe('8,6%');
    expect(formatarPercentual(null)).toBe('—');
    expect(tetoRedondo(470)).toBe(500);
    expect(tetoRedondo(120)).toBe(200);
    expect(tetoRedondo(0)).toBe(1);
  });

  it('rejeita datas impossíveis', () => {
    expect(paraData('2026-02-30')).toBeNull();
    expect(paraData(undefined)).toBeNull();
  });
});
