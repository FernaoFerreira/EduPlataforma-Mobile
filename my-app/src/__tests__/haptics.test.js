import React from 'react';
import { Text } from 'react-native';
import { render, fireEvent, waitFor, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import haptics, {
  configurarHaptics,
  dispararHaptico,
  hapticsHabilitado,
  __definirAmbienteHaptics,
} from '../services/haptics';
import { vibrarDispositivo, setDispositivoBackend, resetDispositivoBackend } from '../services/dispositivo';
import { PreferenciasProvider } from '../context/PreferenciasContext';
import { DadosProvider } from '../context/DadosContext';
import { FeedbackProvider, useFeedback } from '../context/FeedbackContext';
import ConfiguracoesScreen from '../screens/ConfiguracoesScreen';
import FinanceiroScreen from '../screens/FinanceiroScreen';
import CampoSelecao from '../components/CampoSelecao';
import { CHAVES_STORAGE } from '../services/storage';

/** Biblioteca falsa com a mesma forma da API do expo-haptics. */
function criarBibliotecaFalsa() {
  return {
    selectionAsync: jest.fn(() => Promise.resolve()),
    notificationAsync: jest.fn(() => Promise.resolve()),
    impactAsync: jest.fn(() => Promise.resolve()),
    NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
    ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
  };
}

/** Relógio que avança 1 s a cada leitura: nenhum disparo cai na janela anti-duplicidade. */
function relogioQueAvanca() {
  let t = 0;
  return () => (t += 1000);
}

let lib;
beforeEach(() => {
  lib = criarBibliotecaFalsa();
  __definirAmbienteHaptics({ biblioteca: lib, agora: relogioQueAvanca() });
});

afterAll(() => {
  __definirAmbienteHaptics();
  resetDispositivoBackend();
});

describe('Serviço de haptics', () => {
  it('cada método chama a API correspondente do expo-haptics', () => {
    expect(haptics.selection()).toBe(true);
    haptics.light();
    haptics.medium();
    haptics.heavy();
    haptics.success();
    haptics.warning();
    haptics.error();

    expect(lib.selectionAsync).toHaveBeenCalledTimes(1);
    expect(lib.impactAsync.mock.calls).toEqual([['light'], ['medium'], ['heavy']]);
    expect(lib.notificationAsync.mock.calls).toEqual([['success'], ['warning'], ['error']]);
  });

  it('dispararHaptico aceita o nome do tipo e ignora nomes vazios ou desconhecidos', () => {
    expect(dispararHaptico('success')).toBe(true);
    expect(dispararHaptico(null)).toBe(false);
    expect(dispararHaptico('explosao')).toBe(false);
    expect(lib.notificationAsync).toHaveBeenCalledTimes(1);
  });

  it('desativado, não vibra em nenhum tipo', () => {
    configurarHaptics({ habilitado: false });
    expect(hapticsHabilitado()).toBe(false);
    ['selection', 'light', 'medium', 'heavy', 'success', 'warning', 'error'].forEach((t) => {
      expect(haptics[t]()).toBe(false);
    });
    expect(lib.selectionAsync).not.toHaveBeenCalled();
    expect(lib.impactAsync).not.toHaveBeenCalled();
    expect(lib.notificationAsync).not.toHaveBeenCalled();

    configurarHaptics({ habilitado: true });
    expect(haptics.light()).toBe(true);
  });

  it('falhas da biblioteca (síncronas ou assíncronas) não quebram a operação', async () => {
    lib.impactAsync.mockImplementation(() => { throw new Error('sem motor háptico'); });
    lib.notificationAsync.mockImplementation(() => Promise.reject(new Error('indisponível')));

    expect(() => haptics.medium()).not.toThrow();
    expect(haptics.medium()).toBe(false);
    expect(haptics.success()).toBe(true); // pedido feito; a rejeição é absorvida
    await Promise.resolve(); // nenhuma rejeição não tratada escapa
  });

  it('descarta um segundo disparo colado no anterior (sem vibração duplicada)', () => {
    let agora = 0;
    __definirAmbienteHaptics({ biblioteca: lib, agora: () => agora });

    expect(haptics.selection()).toBe(true);
    agora = 30;
    expect(haptics.success()).toBe(false);
    agora = 200;
    expect(haptics.success()).toBe(true);
    expect(lib.selectionAsync).toHaveBeenCalledTimes(1);
    expect(lib.notificationAsync).toHaveBeenCalledTimes(1);
  });

  it('a vibração da Etapa 7 (vibrarDispositivo) também respeita a preferência', () => {
    const vibrar = jest.fn(() => true);
    setDispositivoBackend({ vibrar });
    expect(vibrarDispositivo(100)).toBe(true);
    configurarHaptics({ habilitado: false });
    expect(vibrarDispositivo(100)).toBe(false);
    expect(vibrar).toHaveBeenCalledTimes(1);
    resetDispositivoBackend();
  });
});

describe('Integração com a interface', () => {
  function Gatilhos() {
    const { mostrar } = useFeedback();
    return (
      <>
        <Text onPress={() => mostrar('ok')}>Sucesso</Text>
        <Text onPress={() => mostrar('falhou', 'erro')}>Erro</Text>
        <Text onPress={() => mostrar('cuidado', 'aviso')}>Aviso</Text>
        <Text onPress={() => mostrar('carregando...', 'info')}>Info</Text>
        <Text onPress={() => mostrar('excluído', 'info', { haptico: 'medium' })}>Excluir</Text>
        <Text onPress={() => mostrar('salvo', 'sucesso', { haptico: null })}>SemVibrar</Text>
      </>
    );
  }

  it('mostrar() vibra conforme o tipo da mensagem, com sobrescrita por chamada', async () => {
    const { getByText } = await render(
      <FeedbackProvider>
        <Gatilhos />
      </FeedbackProvider>
    );
    for (const rotulo of ['Sucesso', 'Erro', 'Aviso', 'Info', 'Excluir', 'SemVibrar']) {
      await fireEvent.press(getByText(rotulo));
    }
    expect(lib.notificationAsync.mock.calls).toEqual([['success'], ['error'], ['warning']]);
    expect(lib.impactAsync.mock.calls).toEqual([['medium']]);
  });

  it('selecionar uma opção dá um toque de seleção', async () => {
    const aoSelecionar = jest.fn();
    const { getByRole } = await render(
      <CampoSelecao rotulo="Teste" opcoes={[{ valor: 'a', texto: 'A' }]} onSelecionar={aoSelecionar} />
    );
    await fireEvent.press(getByRole('radio', { name: 'A' }));
    expect(aoSelecionar).toHaveBeenCalledWith('a');
    expect(lib.selectionAsync).toHaveBeenCalledTimes(1);
  });

  function renderConfiguracoes() {
    return render(
      <PreferenciasProvider>
        <DadosProvider dadosIniciais={{}}>
          <FeedbackProvider>
            <ConfiguracoesScreen />
          </FeedbackProvider>
        </DadosProvider>
      </PreferenciasProvider>
    );
  }

  it('o interruptor das Configurações desliga o háptico em todo o app e a escolha persiste', async () => {
    const primeira = await renderConfiguracoes();
    const interruptor = () => primeira.getByLabelText('Feedback tátil');
    await waitFor(() => expect(interruptor().props.accessibilityState.checked).toBe(true));

    await fireEvent.press(interruptor());
    expect(interruptor().props.accessibilityState.checked).toBe(false);
    expect(hapticsHabilitado()).toBe(false);
    expect(primeira.getByText(/nenhuma interação vibra/)).toBeTruthy();

    // Com a preferência desligada, interações não vibram mais
    lib.selectionAsync.mockClear();
    await fireEvent.press(primeira.getByRole('radio', { name: 'Escuro' }));
    expect(lib.selectionAsync).not.toHaveBeenCalled();

    await waitFor(async () => {
      const salvas = JSON.parse(await AsyncStorage.getItem(CHAVES_STORAGE.PREFERENCIAS));
      expect(salvas.hapticsHabilitado).toBe(false);
    });
    await primeira.unmount();

    // "Reabre" o app: a preferência salva volta desligada
    __definirAmbienteHaptics({ biblioteca: lib, agora: relogioQueAvanca() }); // estado do módulo zerado
    const segunda = await renderConfiguracoes();
    await waitFor(() =>
      expect(segunda.getByLabelText('Feedback tátil').props.accessibilityState.checked).toBe(false)
    );
    expect(hapticsHabilitado()).toBe(false);

    // Religar confirma com uma vibração de sucesso
    lib.notificationAsync.mockClear();
    await act(async () => {
      await fireEvent.press(segunda.getByLabelText('Feedback tátil'));
    });
    expect(hapticsHabilitado()).toBe(true);
    expect(lib.notificationAsync).toHaveBeenCalledWith('success');
  });
});

describe('Dashboard financeiro na tela', () => {
  // Só a data é congelada (02/12/2026); timers continuam reais.
  beforeEach(() => {
    jest.useFakeTimers({
      now: new Date(2026, 11, 2, 10, 0),
      doNotFake: [
        'hrtime', 'nextTick', 'performance', 'queueMicrotask', 'requestAnimationFrame',
        'cancelAnimationFrame', 'requestIdleCallback', 'cancelIdleCallback', 'setImmediate',
        'clearImmediate', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout',
      ],
    });
  });
  afterEach(() => jest.useRealTimers());

  function renderFinanceiro(dadosIniciais = {}) {
    return render(
      <PreferenciasProvider>
        <DadosProvider dadosIniciais={dadosIniciais}>
          <FeedbackProvider>
            <FinanceiroScreen />
          </FeedbackProvider>
        </DadosProvider>
      </PreferenciasProvider>
    );
  }

  it('calcula os indicadores com os dados reais, reage ao período e ao registro de pagamento', async () => {
    const tela = await renderFinanceiro();
    const { getByText, getAllByText, getByRole, getByLabelText, queryByText } = tela;

    // 12 meses (padrão): pag-1 + pag-2 pagos; pag-3 venceu em 01/10 → atrasado
    expect(getByText('Últimos 12 meses: 01/01/2026 a 02/12/2026')).toBeTruthy();
    expect(getAllByText('R$ 528,90').length).toBeGreaterThanOrEqual(2); // período e total
    expect(getByText('R$ 49,90 vencidos')).toBeTruthy();
    expect(getByText('8,6%')).toBeTruthy(); // 49,90 ÷ (528,90 + 49,90)
    expect(getByLabelText('Gráfico de rosca da situação dos pagamentos no período')).toBeTruthy();

    // Interação na legenda e nas barras
    await fireEvent.press(getByRole('button', { name: /^Atrasados:/ }));
    expect(getByRole('button', { name: /^Atrasados:/, selected: true })).toBeTruthy();
    await fireEvent.press(getByRole('button', { name: 'Anual: R$ 479,00' }));
    expect(getByText(/1 pagamento aprovado · 91% da receita do período/)).toBeTruthy();
    expect(lib.selectionAsync).toHaveBeenCalled();

    // Gráficos de linha e de colunas: com largura medida, plotam os meses reais
    const layout = { nativeEvent: { layout: { width: 340, height: 240 } } };
    await fireEvent(getByLabelText(/^Gráfico de receita por mês/), 'layout', layout);
    // Eixos ficam ocultos ao leitor de tela (os valores estão nos alvos de toque).
    // Em 340 px cabem 5 rótulos: um a cada 3 meses, ancorado no mês atual.
    const oculto = { includeHiddenElements: true };
    expect(['dez/26', 'set/26', 'jun/26', 'mar/26'].every((m) => getByText(m, oculto))).toBe(true);
    expect(queryByText('jan/26', oculto)).toBeNull();
    expect(getByText('R$ 500', oculto)).toBeTruthy(); // teto do eixo Y para o máximo de R$ 479,00
    await fireEvent.press(getByRole('button', { name: 'janeiro de 2026: R$ 479,00' }));
    expect(getByText('janeiro de 2026: R$ 479,00')).toBeTruthy();
    await fireEvent.press(getByRole('button', { name: 'setembro de 2026: R$ 49,90' }));
    expect(getByText('setembro de 2026: R$ 49,90')).toBeTruthy();

    await fireEvent(getByLabelText(/^Gráfico de novas assinaturas/), 'layout', layout);
    await fireEvent.press(getByRole('button', { name: 'março de 2026: 1 nova assinatura' }));
    expect(getByText('março de 2026: 1 nova assinatura')).toBeTruthy();

    // 7 dias: não há registros → estados vazios, nada simulado
    await fireEvent.press(getByRole('radio', { name: '7 dias' }));
    expect(getByText('Nenhum pagamento aprovado no período')).toBeTruthy();
    expect(getByText('Nenhum pagamento no período')).toBeTruthy();
    expect(getByText('Sem cobranças vencidas no período.')).toBeTruthy();
    expect(queryByText('8,6%')).toBeNull();

    // Registrar o pagamento atrasado: vira receita de hoje (dezembro)
    await fireEvent.press(getByLabelText('Registrar pagamento de R$ 49,90'));
    expect(getByText('Pagamento registrado.')).toBeTruthy();
    expect(lib.notificationAsync).toHaveBeenCalledWith('success');
    expect(getAllByText('R$ 49,90').length).toBeGreaterThanOrEqual(2); // receita do período e do mês
    expect(getByText(/pago em 02\/12\/2026/)).toBeTruthy();
    expect(getByLabelText(/Gráfico de receita por dia/)).toBeTruthy();
  });

  it('sem nenhum registro financeiro, mostra estados vazios informativos', async () => {
    const { getByText } = await renderFinanceiro({ pagamentos: [], assinaturas: [], planos: [] });
    expect(getByText('Sem pagamentos')).toBeTruthy();
    expect(getByText('Nenhuma assinatura iniciada no período')).toBeTruthy();
    expect(getByText('Sem receita por plano no período')).toBeTruthy();
  });
});
