import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import App from '../../App';

describe('App e Navegação integrada (Abas + Pilhas)', () => {
  it('monta os provedores, carrega dados iniciais e navega entre abas e pilhas', async () => {
    const { findByText, getByText, getByLabelText, getByRole } = await render(<App />);

    expect(await findByText('Visão geral da plataforma')).toBeTruthy();

    // Aba Cursos -> Novo curso -> Cancelar -> Editar curso -> Cancelar -> Categorias -> Nova/Editar
    await fireEvent.press(getByLabelText('Cursos, aba'));
    expect(getByText('3 cursos encontrados')).toBeTruthy();

    await fireEvent.press(getByRole('button', { name: 'Novo curso' }));
    expect(getByRole('button', { name: 'Cadastrar curso' })).toBeTruthy();
    await fireEvent.press(getByRole('button', { name: 'Cancelar' }));

    await fireEvent.press(getByLabelText('Editar React Native do zero'));
    expect(getByRole('button', { name: 'Salvar alterações' })).toBeTruthy();
    await fireEvent.press(getByRole('button', { name: 'Cancelar' }));

    await fireEvent.press(getByLabelText('Categorias'));
    await fireEvent.press(getByRole('button', { name: 'Nova categoria' }));
    expect(getByRole('button', { name: 'Criar categoria' })).toBeTruthy();
    await fireEvent.press(getByRole('button', { name: 'Cancelar' }));

    await fireEvent.press(getByLabelText('Editar Programação'));
    expect(getByRole('button', { name: 'Salvar alterações' })).toBeTruthy();

    // Aba Matrículas -> Nova matrícula
    await fireEvent.press(getByLabelText('Matrículas, aba'));
    expect(getByText('Filtrar matrículas')).toBeTruthy();
    await fireEvent.press(getByRole('button', { name: 'Nova matrícula' }));
    expect(getByRole('button', { name: 'Registrar matrícula' })).toBeTruthy();

    // Aba Pessoas -> Nova pessoa -> Cancelar -> Editar pessoa
    await fireEvent.press(getByLabelText('Pessoas, aba'));
    expect(getByText('Filtrar por perfil')).toBeTruthy();
    await fireEvent.press(getByRole('button', { name: 'Nova pessoa' }));
    expect(getByRole('button', { name: 'Cadastrar pessoa' })).toBeTruthy();
    await fireEvent.press(getByRole('button', { name: 'Cancelar' }));

    await fireEvent.press(getByLabelText('Editar Ana Ribeiro'));
    expect(getByRole('button', { name: 'Salvar alterações' })).toBeTruthy();

    // Aba Financeiro
    await fireEvent.press(getByLabelText('Financeiro, aba'));
    expect(getByText('Assinaturas')).toBeTruthy();
  });
});

describe('Atalhos do Painel com o app recém-aberto', () => {
  it('a Trilha abre Categorias sem visitar a aba Cursos antes', async () => {
    const { findByText, getByLabelText, findByRole } = await render(<App />);

    expect(await findByText('Visão geral da plataforma')).toBeTruthy();

    await fireEvent.press(getByLabelText('Categorias: 3 registros'));
    expect(await findByRole('button', { name: 'Nova categoria' })).toBeTruthy();
  });
});
