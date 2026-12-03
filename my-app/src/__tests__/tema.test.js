import React from 'react';
import { Alert, StyleSheet, Text } from 'react-native';
import { render, fireEvent, waitFor, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import App from '../../App';
import { DadosProvider } from '../context/DadosContext';
import { FeedbackProvider } from '../context/FeedbackContext';
import {
  PreferenciasProvider,
  usePreferencias,
  resolverTema,
} from '../context/PreferenciasContext';
import { coresClaro, coresEscuro, obterTema, criarTipografia } from '../theme';
import { useEstilos, useTema } from '../theme/useTema';
import ConfiguracoesScreen from '../screens/ConfiguracoesScreen';
import { CHAVES_STORAGE } from '../services/storage';

/** Cor final de um elemento <Text>, depois de achatar a lista de estilos. */
const corDoTexto = (elemento) => StyleSheet.flatten(elemento.props.style)?.color;

// ---------------------------------------------------------------------------
// Contraste WCAG 2.1 (fórmula oficial de luminância relativa)
// ---------------------------------------------------------------------------
function luminancia(hex) {
  const canais = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = canais.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contraste(a, b) {
  const [claro, escuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (claro + 0.05) / (escuro + 0.05);
}

// [cor do texto, cor do fundo] — todas as combinações de texto usadas no app.
const PARES_DE_TEXTO = [
  ['tinta', 'papel'], ['tinta', 'fundo'],
  ['textoSecundario', 'papel'], ['textoSecundario', 'fundo'],
  ['primaria', 'papel'], ['primaria', 'fundo'], ['primaria', 'primariaClara'],
  ['acento', 'papel'], ['erro', 'papel'], ['tinta', 'erroClaro'],
  ['sobrePrimaria', 'primaria'], ['sobrePrimaria', 'primariaEscura'],
  ['sobrePrimaria', 'sucesso'], ['sobrePrimaria', 'erro'], ['sobrePrimaria', 'aviso'],
  ['sucesso', 'sucessoClaro'], ['aviso', 'avisoClaro'], ['erro', 'erroClaro'],
  ['realceTexto', 'primariaClara'], ['textoSecundario', 'fundo'],
];

describe('Tokens de tema', () => {
  it.each([
    ['claro', coresClaro],
    ['escuro', coresEscuro],
  ])('o tema %s tem contraste AA (4.5:1) em todas as combinações de texto', (_nome, cores) => {
    const reprovados = PARES_DE_TEXTO
      .map(([texto, fundo]) => ({ texto, fundo, razao: contraste(cores[texto], cores[fundo]) }))
      .filter(({ razao }) => !(razao >= 4.5));
    expect(reprovados).toEqual([]);
  });

  it('os dois temas definem exatamente os mesmos tokens de cor', () => {
    expect(Object.keys(coresEscuro).sort()).toEqual(Object.keys(coresClaro).sort());
  });

  it('a tipografia usa as cores do tema e preserva tamanhos e pesos', () => {
    const claro = obterTema('claro').tipografia;
    const escuro = obterTema('escuro').tipografia;

    expect(claro.corpo.color).toBe(coresClaro.tinta);
    expect(escuro.corpo.color).toBe(coresEscuro.tinta);
    expect(escuro.apoio.color).toBe(coresEscuro.textoSecundario);

    for (const nivel of Object.keys(claro)) {
      const { color: _c1, ...medidasClaro } = claro[nivel];
      const { color: _c2, ...medidasEscuro } = escuro[nivel];
      expect(medidasEscuro).toEqual(medidasClaro);
    }
    expect(criarTipografia(coresEscuro)).toEqual(escuro);
  });

  it('obterTema devolve objetos estáveis e cai no claro para valores desconhecidos', () => {
    expect(obterTema('escuro')).toBe(obterTema('escuro'));
    expect(obterTema('qualquer').nome).toBe('claro');
    expect(obterTema('escuro').escuro).toBe(true);
  });

  it('resolverTema traduz a preferência (inclusive "sistema") no tema aplicado', () => {
    expect(resolverTema('claro', 'dark')).toBe('claro');
    expect(resolverTema('escuro', 'light')).toBe('escuro');
    expect(resolverTema('sistema', 'dark')).toBe('escuro');
    expect(resolverTema('sistema', 'light')).toBe('claro');
    expect(resolverTema('sistema', null)).toBe('claro');
    expect(resolverTema('invalido', 'dark')).toBe('claro');
  });
});

describe('useTema e useEstilos', () => {
  const criarEstilos = ({ cores, tipografia }) => ({
    titulo: { ...tipografia.titulo },
    caixa: { backgroundColor: cores.papel },
  });

  function Amostra() {
    const estilos = useEstilos(criarEstilos);
    const { nome } = useTema();
    const { definirTema } = usePreferencias();
    return (
      <>
        <Text style={estilos.titulo}>{`tema:${nome}`}</Text>
        <Text onPress={() => definirTema('escuro')}>Escurecer</Text>
        <Text onPress={() => definirTema('sistema')}>Sistema</Text>
        <Text onPress={() => definirTema('roxo')}>Invalido</Text>
      </>
    );
  }

  it('recria os estilos com as cores do novo tema assim que ele muda', async () => {
    const { getByText } = await render(
      <PreferenciasProvider>
        <Amostra />
      </PreferenciasProvider>
    );

    await waitFor(() => expect(getByText('tema:claro')).toBeTruthy());
    expect(corDoTexto(getByText('tema:claro'))).toBe(coresClaro.tinta);

    await fireEvent.press(getByText('Escurecer'));
    expect(corDoTexto(getByText('tema:escuro'))).toBe(coresEscuro.tinta);

    // Valor inválido é ignorado
    await fireEvent.press(getByText('Invalido'));
    expect(getByText('tema:escuro')).toBeTruthy();

    // No ambiente de testes o sistema informa aparência clara
    await fireEvent.press(getByText('Sistema'));
    expect(getByText('tema:claro')).toBeTruthy();
  });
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

describe('ConfiguracoesScreen', () => {
  it('organiza as preferências em seções e mostra informações reais do app', async () => {
    const { getByText, getByRole } = await renderConfiguracoes();

    expect(getByText('Aparência')).toBeTruthy();
    expect(getByText('Preferências da aplicação')).toBeTruthy();
    expect(getByText('Informações da aplicação')).toBeTruthy();
    expect(getByText('EduPlataforma')).toBeTruthy();
    expect(getByText('1.0.0')).toBeTruthy();
    expect(getByRole('radio', { name: 'Claro', selected: true })).toBeTruthy();
  });

  it('altera tema, bibliografia e aluno ativo no estado global e persiste', async () => {
    const { getByText, getByRole, getByLabelText } = await renderConfiguracoes();

    await fireEvent.press(getByRole('radio', { name: 'Escuro' }));
    expect(getByRole('radio', { name: 'Escuro', selected: true })).toBeTruthy();
    expect(getByText('Tema escuro aplicado em todas as telas.')).toBeTruthy();
    // a própria tela já usa a tipografia do tema escuro
    expect(corDoTexto(getByText('Aparência'))).toBe(coresEscuro.tinta);

    await fireEvent.press(getByRole('radio', { name: 'Automático' }));
    expect(getByText(/Seguindo o sistema/)).toBeTruthy();

    const interruptor = getByLabelText('Exibir bibliografia nos cursos');
    expect(interruptor.props.accessibilityState.checked).toBe(true);
    await fireEvent.press(interruptor);
    expect(getByText(/Desativada/)).toBeTruthy();

    await fireEvent.press(getByRole('radio', { name: 'Carla Menezes' }));
    expect(getByRole('radio', { name: 'Carla Menezes', selected: true })).toBeTruthy();

    await waitFor(async () => {
      const salvas = JSON.parse(await AsyncStorage.getItem(CHAVES_STORAGE.PREFERENCIAS));
      expect(salvas).toMatchObject({ tema: 'sistema', exibirBibliografia: false });
      expect(salvas.alunoAtivoId).toBeTruthy();
    });
  });

  it('restaura as preferências padrão após confirmação', async () => {
    const alerta = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, botoes) => {
      botoes.find((b) => b.style === 'destructive').onPress();
    });
    const { getByRole, getByText } = await renderConfiguracoes();

    await fireEvent.press(getByRole('radio', { name: 'Escuro' }));
    await act(async () => {
      await fireEvent.press(getByRole('button', { name: 'Restaurar preferências padrão' }));
    });

    expect(alerta).toHaveBeenCalled();
    expect(getByRole('radio', { name: 'Claro', selected: true })).toBeTruthy();
    expect(getByText('Preferências restauradas.')).toBeTruthy();
    alerta.mockRestore();
  });
});

describe('Integração: tema escolhido em Configurações vale para o app inteiro', () => {
  it('abre Configurações pelo cabeçalho, aplica o tema escuro em outras telas e mantém após reiniciar', async () => {
    const primeiraSessao = await render(<App />);
    const { findByText, getByText, getByLabelText, getByRole } = primeiraSessao;

    const titulo = await findByText('Visão geral da plataforma');
    expect(corDoTexto(titulo)).toBe(coresClaro.tinta);

    await fireEvent.press(getByLabelText('Cursos, aba'));
    expect(corDoTexto(getByText('3 cursos encontrados'))).toBe(coresClaro.textoSecundario);

    // Acesso direto pelo cabeçalho da aba Cursos, sem passar pelo painel
    await fireEvent.press(getByLabelText('Configurações'));
    await fireEvent.press(getByRole('radio', { name: 'Escuro' }));
    expect(getByRole('radio', { name: 'Escuro', selected: true })).toBeTruthy();
    expect(corDoTexto(getByText('Aparência'))).toBe(coresEscuro.tinta);

    // As telas abaixo (abas Painel e Cursos, ainda montadas) já mudaram:
    // textos, componentes reutilizáveis e rótulos de formulário.
    const oculto = { includeHiddenElements: true };
    expect(corDoTexto(getByText('3 cursos encontrados', oculto))).toBe(coresEscuro.textoSecundario);
    expect(corDoTexto(getByText('React Native do zero', oculto))).toBe(coresEscuro.tinta);
    expect(corDoTexto(getByText('Buscar curso', oculto))).toBe(coresEscuro.tinta);
    expect(corDoTexto(getByText('Visão geral da plataforma', oculto))).toBe(coresEscuro.tinta);

    await waitFor(async () => {
      const salvas = JSON.parse(await AsyncStorage.getItem(CHAVES_STORAGE.PREFERENCIAS));
      expect(salvas.tema).toBe('escuro');
    });
    await primeiraSessao.unmount();

    // "Reinicia" o app: a preferência salva é carregada
    const segundaSessao = await render(<App />);
    await waitFor(() =>
      expect(corDoTexto(segundaSessao.getByText('Visão geral da plataforma'))).toBe(coresEscuro.tinta)
    );
    // e a tela de Configurações continua mostrando a escolha feita
    await fireEvent.press(segundaSessao.getByLabelText('Configurações'));
    expect(segundaSessao.getByRole('radio', { name: 'Escuro', selected: true })).toBeTruthy();
  });
});
