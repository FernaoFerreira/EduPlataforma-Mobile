import React from 'react';
import { Text, Alert } from 'react-native';
import { render, fireEvent, act } from '@testing-library/react-native';
import Botao from '../components/Botao';
import BotaoFlutuante from '../components/BotaoFlutuante';
import CampoTexto from '../components/CampoTexto';
import CampoSelecao from '../components/CampoSelecao';
import { Cartao, Etiqueta, TituloSecao, EstadoVazio } from '../components/Cartao';
import LinhaLista, { BotaoAcao } from '../components/LinhaLista';
import Tela, { Grade } from '../components/Tela';
import { Trilha, CartaoMetrica } from '../components/Trilha';
import { FeedbackProvider, useFeedback } from '../context/FeedbackContext';

describe('Componentes reutilizáveis e FeedbackContext', () => {
  it('Botao aciona onPress quando ativo e bloqueia quando desabilitado ou carregando', async () => {
    const onPress = jest.fn();
    const { getByRole, rerender } = await render(
      <Botao
        titulo="Salvar"
        onPress={onPress}
        variante="secundaria"
        tamanho="grande"
        iconeEsquerda={<Text>+</Text>}
      />
    );

    await fireEvent.press(getByRole('button', { name: 'Salvar' }));
    expect(onPress).toHaveBeenCalledTimes(1);

    await rerender(<Botao titulo="Salvar" onPress={onPress} desabilitado variante="inexistente" />);
    await fireEvent.press(getByRole('button', { name: 'Salvar' }));
    expect(onPress).toHaveBeenCalledTimes(1);

    await rerender(<Botao titulo="Salvar" onPress={onPress} carregando />);
    await fireEvent.press(getByRole('button', { name: 'Salvar' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('BotaoFlutuante exibe ação principal e dispara clique', async () => {
    const onPress = jest.fn();
    const { getByRole } = await render(<BotaoFlutuante titulo="Novo curso" onPress={onPress} />);
    await fireEvent.press(getByRole('button', { name: 'Novo curso' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('CampoTexto exibe rótulo, ajuda, erro e propaga digitação e foco', async () => {
    const onChangeText = jest.fn();
    const { getByLabelText, getByText, rerender } = await render(
      <CampoTexto
        rotulo="Título"
        valor=""
        onChangeText={onChangeText}
        ajuda="Texto de apoio"
        obrigatorio
      />
    );

    expect(getByText('Texto de apoio')).toBeTruthy();
    const input = getByLabelText('Título, campo obrigatório');
    await fireEvent(input, 'focus');
    await fireEvent.changeText(input, 'React Native');
    await fireEvent(input, 'blur');
    expect(onChangeText).toHaveBeenCalledWith('React Native');

    await rerender(
      <CampoTexto
        rotulo="Título"
        valor=""
        onChangeText={onChangeText}
        erro="Informe o título."
        multilinha
      />
    );
    expect(getByText(/Informe o título\./)).toBeTruthy();
  });

  it('CampoSelecao renderiza opções, estado vazio, erro e permite selecionar', async () => {
    const onSelecionar = jest.fn();
    const opcoes = [
      { valor: 'cat-1', texto: 'Programação' },
      { valor: 'cat-2', texto: 'Design' },
    ];
    const { getByLabelText, getByText, rerender } = await render(
      <CampoSelecao
        rotulo="Categoria"
        opcoes={opcoes}
        valorSelecionado="cat-1"
        onSelecionar={onSelecionar}
        erro="Escolha uma opção"
        obrigatorio
      />
    );

    await fireEvent.press(getByLabelText('Design'));
    expect(onSelecionar).toHaveBeenCalledWith('cat-2');
    expect(getByText(/Escolha uma opção/)).toBeTruthy();

    await rerender(
      <CampoSelecao
        rotulo="Categoria"
        opcoes={[]}
        valorSelecionado={null}
        onSelecionar={onSelecionar}
        mensagemVazia="Sem categorias."
      />
    );
    expect(getByText('Sem categorias.')).toBeTruthy();
  });

  it('Cartao, Etiqueta, TituloSecao e EstadoVazio exibem conteúdo com acessibilidade', async () => {
    const onPress = jest.fn();
    const { getByRole, getByText } = await render(
      <Tela comRolagem={false}>
        <TituloSecao texto="Seção Principal" apoio="Subtítulo" />
        <Cartao onPress={onPress} rotuloAcessivel="Abrir item" faixa="#146C43">
          <Etiqueta texto="Ativo" tom="sucesso" />
          <Etiqueta texto="Outro" tom="desconhecido" />
        </Cartao>
        <EstadoVazio titulo="Vazio" descricao="Nada por aqui">
          <Text>Ação sugerida</Text>
        </EstadoVazio>
        <Grade>
          <Text>Coluna 1</Text>
          <Text>Coluna 2</Text>
        </Grade>
      </Tela>
    );

    expect(getByText('Seção Principal')).toBeTruthy();
    expect(getByText('Subtítulo')).toBeTruthy();
    expect(getByText('Ativo')).toBeTruthy();
    expect(getByText('Vazio')).toBeTruthy();
    await fireEvent.press(getByRole('button', { name: 'Abrir item' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('LinhaLista pede confirmação via Alert antes de excluir e aciona edição', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const onEditar = jest.fn();
    const onExcluir = jest.fn();

    const { getByLabelText } = await render(
      <LinhaLista
        titulo="Banco de Dados"
        descricao="Modelagem SQL"
        detalhe="32h"
        etiquetas={[<Etiqueta key="1" texto="Publicado" tom="sucesso" />]}
        onEditar={onEditar}
        onExcluir={onExcluir}
        acoesExtras={<BotaoAcao texto="Módulos" onPress={() => {}} ativo />}
      />
    );

    await fireEvent.press(getByLabelText('Editar Banco de Dados'));
    expect(onEditar).toHaveBeenCalledTimes(1);

    await fireEvent.press(getByLabelText('Excluir Banco de Dados'));
    expect(alertSpy).toHaveBeenCalledTimes(1);
    const botoesAlerta = alertSpy.mock.calls[0][2];
    const botaoConfirmar = botoesAlerta.find((b) => b.style === 'destructive');
    botaoConfirmar.onPress();
    expect(onExcluir).toHaveBeenCalledTimes(1);

    alertSpy.mockRestore();
  });

  it('Trilha e CartaoMetrica renderizam métricas e atalhos acionáveis', async () => {
    const irCategorias = jest.fn();
    const irPessoas = jest.fn();
    const { getByLabelText, getByText } = await render(
      <>
        <Trilha
          etapas={[
            { nome: 'Categorias', total: 1, onPress: irCategorias },
            { nome: 'Cursos', total: 3, onPress: () => {} },
          ]}
        />
        <CartaoMetrica rotulo="Pessoas" valor={6} apoio="3 alunos" onPress={irPessoas} />
        <CartaoMetrica rotulo="Estático" valor={10} />
      </>
    );

    await fireEvent.press(getByLabelText('Categorias: 1 registro'));
    expect(irCategorias).toHaveBeenCalledTimes(1);

    await fireEvent.press(getByLabelText('Pessoas: 6'));
    expect(irPessoas).toHaveBeenCalledTimes(1);
    expect(getByText('Estático')).toBeTruthy();
  });

  it('FeedbackProvider exibe alertas visuais e valida uso fora do provider', async () => {
    jest.useFakeTimers();
    function Disparador() {
      const { mostrar } = useFeedback();
      return (
        <>
          <Botao titulo="Avisar" onPress={() => mostrar('Operação concluída!', 'sucesso')} />
          <Botao titulo="AvisarErro" onPress={() => mostrar('Falha na validação', 'erro')} />
        </>
      );
    }

    const { getByRole, getByText } = await render(
      <FeedbackProvider>
        <Disparador />
      </FeedbackProvider>
    );

    await fireEvent.press(getByRole('button', { name: 'Avisar' }));
    expect(getByText('Operação concluída!')).toBeTruthy();

    await fireEvent.press(getByRole('button', { name: 'AvisarErro' }));
    expect(getByText('Falha na validação')).toBeTruthy();

    await act(async () => {
      jest.runAllTimers();
    });
    jest.useRealTimers();

    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    function SemProvider() {
      useFeedback();
      return null;
    }
    await expect(render(<SemProvider />)).rejects.toThrow(
      'useFeedback precisa estar dentro de <FeedbackProvider>.'
    );
    spy.mockRestore();
  });
});
