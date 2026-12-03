import React from 'react';
import { Alert, Platform } from 'react-native';
import { render, fireEvent, act, waitFor } from '@testing-library/react-native';
import { DadosProvider } from '../context/DadosContext';
import { FeedbackProvider } from '../context/FeedbackContext';
import { PreferenciasProvider } from '../context/PreferenciasContext';
import PainelScreen from '../screens/PainelScreen';
import CursosScreen from '../screens/CursosScreen';
import CursoDetalheScreen from '../screens/CursoDetalheScreen';
import CursoFormScreen from '../screens/CursoFormScreen';
import ModulosScreen from '../screens/ModulosScreen';
import CategoriasScreen from '../screens/CategoriasScreen';
import CategoriaFormScreen from '../screens/CategoriaFormScreen';
import UsuariosScreen from '../screens/UsuariosScreen';
import UsuarioFormScreen from '../screens/UsuarioFormScreen';
import MatriculasScreen from '../screens/MatriculasScreen';
import MatriculaFormScreen from '../screens/MatriculaFormScreen';
import CertificadoScreen from '../screens/CertificadoScreen';
import FinanceiroScreen from '../screens/FinanceiroScreen';
import { setDispositivoBackend, resetDispositivoBackend } from '../services/dispositivo';
import { enfileirar, moverParaFalhas, lerFila } from '../services/fila';
import { atualizarContagens } from '../services/sincronizacao';

function renderComProvedores(ui, dadosIniciais = {}) {
  return render(
    <PreferenciasProvider>
      <DadosProvider dadosIniciais={dadosIniciais}>
        <FeedbackProvider>{ui}</FeedbackProvider>
      </DadosProvider>
    </PreferenciasProvider>
  );
}

function criarNavegacaoMock() {
  return {
    navigate: jest.fn(),
    goBack: jest.fn(),
    setOptions: jest.fn(),
  };
}

describe('Telas e fluxos completos do sistema', () => {
  it('PainelScreen exibe métricas reais, alerta de certificados pendentes e navega pelos atalhos', async () => {
    const nav = criarNavegacaoMock();
    const { getByText, getByRole, getByLabelText, queryByText, queryByRole } = await renderComProvedores(
      <PainelScreen navigation={nav} />
    );

    expect(getByText('Visão geral da plataforma')).toBeTruthy();
    expect(getByText(/3 cursos cadastrados, 2 publicados/)).toBeTruthy();
    expect(getByText(/aluno concluiu um curso e ainda não recebeu o certificado/)).toBeTruthy();

    await fireEvent.press(getByLabelText('Categorias: 3 registros'));
    expect(nav.navigate).toHaveBeenCalledWith('AbaCursos', { screen: 'Categorias', initial: false });

    await fireEvent.press(getByLabelText('Pessoas: 6'));
    expect(nav.navigate).toHaveBeenCalledWith('AbaPessoas', { screen: 'Usuarios' });

    await fireEvent.press(getByRole('button', { name: 'Ver matrículas concluídas' }));
    expect(nav.navigate).toHaveBeenCalledWith('AbaMatriculas', { screen: 'Matriculas' });

    await fireEvent.press(getByRole('button', { name: 'Cadastrar curso' }));
    expect(nav.navigate).toHaveBeenCalledWith('AbaCursos', { screen: 'CursoForm', params: {} });

    await fireEvent.press(getByRole('button', { name: 'Matricular aluno' }));
    expect(nav.navigate).toHaveBeenCalledWith('AbaMatriculas', { screen: 'MatriculaForm' });

    await fireEvent.press(getByRole('button', { name: 'Sincronizar com servidor' }));

    // As preferências ficam na tela de Configurações, não mais no painel.
    expect(queryByText(/Preferências globais/)).toBeNull();
    expect(queryByRole('button', { name: 'Mudar para Tema Escuro' })).toBeNull();
    await fireEvent.press(getByRole('button', { name: 'Testar feedback tátil (Vibração)' }));
    await fireEvent.press(getByRole('button', { name: 'Verificar permissão de notificações' }));
  });

  it('PainelScreen mostra pendências e recusas da fila, com ações para as recusas', async () => {
    const [recusada] = await enfileirar([{ metodo: 'PUT', endpoint: 'cursos', registroId: 'cur-1', corpo: { id: 'cur-1' } }]);
    await enfileirar([{ metodo: 'PATCH', endpoint: 'assinaturas', registroId: 'ass-1', corpo: { ativa: false } }]);
    await moverParaFalhas(recusada.id, new Error('HTTP 400'));
    await atualizarContagens();

    let mensagemAlerta = null;
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation((_t, mensagem, botoes) => {
      mensagemAlerta = mensagem;
      botoes.find((b) => b.style === 'destructive').onPress();
    });
    const { getByText, getByRole, queryByText, findByText } = await renderComProvedores(
      <PainelScreen navigation={criarNavegacaoMock()} />
    );

    // Offline (dados injetados sem servidor): o texto não promete mais substituição.
    expect(getByText('Sem conexão com o servidor. As alterações ficam salvas neste aparelho e são enviadas quando a conexão voltar.')).toBeTruthy();
    expect(getByText('1 alteração(ões) aguardando envio.')).toBeTruthy();
    expect(getByText('1 alteração(ões) recusadas pelo servidor')).toBeTruthy();

    // Tentar de novo: a recusa volta para a fila (offline, fica aguardando)
    await fireEvent.press(getByRole('button', { name: 'Tentar enviar de novo' }));
    await waitFor(() => expect(queryByText(/recusadas pelo servidor/)).toBeNull());
    expect(getByText('2 alteração(ões) aguardando envio.')).toBeTruthy();

    // Sincronizar sem servidor: avisa quantas alterações aguardam envio
    await fireEvent.press(getByRole('button', { name: 'Sincronizar com servidor' }));
    expect(await findByText('Sincronização incompleta: 2 alteração(ões) aguardando envio.')).toBeTruthy();

    // Nova recusa e descarte (confirmado no alerta)
    await act(async () => {
      const [primeira] = await lerFila();
      await moverParaFalhas(primeira.id, new Error('HTTP 400'));
      await atualizarContagens();
    });
    await fireEvent.press(getByRole('button', { name: 'Descartar recusadas' }));
    await waitFor(() => expect(queryByText(/recusadas pelo servidor/)).toBeNull());
    expect(getByText('1 alteração(ões) aguardando envio.')).toBeTruthy();

    // Restaurar avisa que os dados do servidor voltam e descarta as pendências
    await fireEvent.press(getByRole('button', { name: 'Restaurar dados de exemplo' }));
    expect(mensagemAlerta).toMatch(/Com o servidor conectado, os dados do servidor voltam na próxima sincronização\./);
    await waitFor(() => expect(queryByText(/aguardando envio/)).toBeNull());
    expect(await lerFila()).toEqual([]);

    alertSpy.mockRestore();
  });

  it('PainelScreen testa a permissão de notificações só onde ela existe (Android 13+)', async () => {
    const solicitarPermissao = jest.fn(async () => ({ status: 'granted', concedida: true, mensagem: 'Notificações permitidas.' }));
    setDispositivoBackend({ solicitarPermissao });
    jest.replaceProperty(Platform, 'OS', 'android');
    const versao = jest.spyOn(Platform, 'Version', 'get').mockReturnValue(31);
    try {
      const { getByRole, findByText } = await renderComProvedores(<PainelScreen navigation={criarNavegacaoMock()} />);
      const botao = getByRole('button', { name: 'Verificar permissão de notificações' });

      // Android 12: não há pedido de permissão
      await fireEvent.press(botao);
      expect(await findByText(/notificações são permitidas por padrão/)).toBeTruthy();
      expect(solicitarPermissao).not.toHaveBeenCalled();

      // Android 13: pede POST_NOTIFICATIONS pelo serviço
      versao.mockReturnValue(33);
      await fireEvent.press(botao);
      expect(solicitarPermissao).toHaveBeenCalledWith('notificacoes', expect.any(Object));
      expect(await findByText('Notificações permitidas.')).toBeTruthy();
    } finally {
      jest.restoreAllMocks();
      resetDispositivoBackend();
    }
  });

  it('CursosScreen filtra por busca e categoria, limpa filtros, navega e exclui curso', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, botoes) => {
      botoes.find((b) => b.style === 'destructive').onPress();
    });
    const nav = criarNavegacaoMock();
    const { getByLabelText, getByText, getByRole } = await renderComProvedores(
      <CursosScreen navigation={nav} />
    );

    expect(nav.setOptions).toHaveBeenCalled();
    expect(getByText('3 cursos encontrados')).toBeTruthy();

    await fireEvent.press(getByLabelText('Categoria Design'));
    expect(getByText('1 curso encontrado')).toBeTruthy();

    await fireEvent.changeText(getByLabelText('Buscar curso'), 'inexistente');
    expect(getByText('Nenhum curso corresponde ao filtro')).toBeTruthy();

    await fireEvent.press(getByRole('button', { name: 'Limpar filtros' }));
    expect(getByText('3 cursos encontrados')).toBeTruthy();

    await fireEvent.press(getByLabelText('Módulos de React Native do zero'));
    expect(nav.navigate).toHaveBeenCalledWith('Modulos', { cursoId: 'cur-1' });

    await fireEvent.press(getByLabelText('Excluir Fundamentos de interface'));
    expect(getByText('2 cursos encontrados')).toBeTruthy();

    await fireEvent.press(getByRole('button', { name: 'Novo curso' }));
    expect(nav.navigate).toHaveBeenCalledWith('CursoForm', {});
    alertSpy.mockRestore();
  });

  it('CursoDetalheScreen renderiza curso, bibliografia Open Library, compartilhamento e curso removido', async () => {
    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        numFound: 1,
        docs: [
          {
            key: '/works/OL10W',
            title: 'Learning React Native',
            author_name: ['Bonnie Eisenman'],
            first_publish_year: 2017,
            edition_count: 2,
            isbn: ['9781491989142'],
          },
        ],
      }),
    }));

    const nav = criarNavegacaoMock();
    const { getByText, findByText, getByRole, unmount } = await renderComProvedores(
      <CursoDetalheScreen navigation={nav} route={{ params: { cursoId: 'cur-1' } }} />
    );

    expect(getByText('React Native do zero')).toBeTruthy();
    expect(getByText('Ana Ribeiro')).toBeTruthy();
    expect(await findByText('Learning React Native')).toBeTruthy();

    await fireEvent.press(getByRole('button', { name: 'Compartilhar curso' }));
    await fireEvent.press(getByRole('button', { name: 'Editar curso' }));
    expect(nav.navigate).toHaveBeenCalledWith('CursoForm', { cursoId: 'cur-1' });
    await unmount();

    const { getByText: getTextoVazio, getByRole: getBotaoVazio } = await renderComProvedores(
      <CursoDetalheScreen navigation={nav} route={{ params: { cursoId: 'inexistente' } }} />
    );
    expect(getTextoVazio('Curso não encontrado')).toBeTruthy();
    await fireEvent.press(getBotaoVazio('button', { name: 'Voltar para cursos' }));
    expect(nav.goBack).toHaveBeenCalled();
  });

  it('CursoFormScreen valida campos obrigatórios, cadastra novo curso e edita existente', async () => {
    const nav = criarNavegacaoMock();
    const { getByRole, getByLabelText, getByText, unmount } = await renderComProvedores(
      <CursoFormScreen navigation={nav} route={{ params: {} }} />
    );

    await fireEvent.press(getByRole('button', { name: 'Cadastrar curso' }));
    expect(getByText(/Informe o título do curso\./)).toBeTruthy();
    expect(getByText(/Escolha uma categoria\./)).toBeTruthy();

    await fireEvent.changeText(getByLabelText('Título, campo obrigatório'), 'Testes Automatizados');
    await fireEvent.changeText(getByLabelText('Descrição'), 'Jest e RNTL');
    await fireEvent.press(getByLabelText('Programação'));
    await fireEvent.press(getByLabelText('Ana Ribeiro'));
    await fireEvent.changeText(getByLabelText('Carga horária (horas), campo obrigatório'), '24');
    await fireEvent.changeText(getByLabelText('Preço (R$), campo obrigatório'), '149,90');
    await fireEvent.press(getByRole('switch', { name: 'Curso publicado' }));

    await fireEvent.press(getByRole('button', { name: 'Cadastrar curso' }));
    expect(nav.goBack).toHaveBeenCalledTimes(1);
    await unmount();

    const navEdicao = criarNavegacaoMock();
    const { getByRole: getRoleEdicao } = await renderComProvedores(
      <CursoFormScreen navigation={navEdicao} route={{ params: { cursoId: 'cur-1' } }} />
    );
    await fireEvent.press(getRoleEdicao('button', { name: 'Salvar alterações' }));
    expect(navEdicao.goBack).toHaveBeenCalledTimes(1);
  });

  it('ModulosScreen adiciona módulos, expande acordeão, cria e remove aulas e exclui módulo', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, botoes) => {
      const confirmar = botoes.find((b) => b.style === 'destructive');
      if (confirmar) confirmar.onPress();
    });

    const nav = criarNavegacaoMock();
    const { getByLabelText, getByRole, getByText, unmount } = await renderComProvedores(
      <ModulosScreen navigation={nav} route={{ params: { cursoId: 'cur-1' } }} />
    );

    await fireEvent.press(getByRole('button', { name: 'Adicionar módulo' }));
    expect(getByText(/Informe o título do módulo\./)).toBeTruthy();

    await fireEvent.changeText(getByLabelText('Título do módulo, campo obrigatório'), 'Testes e Qualidade');
    await fireEvent.press(getByRole('button', { name: 'Adicionar módulo' }));
    expect(getByText('Módulos (3)')).toBeTruthy();

    await fireEvent.press(getByLabelText(/Módulo 1: Preparando o ambiente/));
    expect(getByText('1. Instalando o Expo')).toBeTruthy();

    // Tenta criar aula vazia -> mensagem de erro
    await fireEvent.press(getByRole('button', { name: 'Adicionar aula' }));
    expect(getByText('Informe o título da aula.')).toBeTruthy();

    await fireEvent.changeText(getByLabelText('Nova aula'), 'Configurando ESLint');
    await fireEvent.press(getByRole('button', { name: 'Adicionar aula' }));
    expect(getByText('3. Configurando ESLint')).toBeTruthy();

    await fireEvent.press(getByLabelText('Excluir aula Configurando ESLint'));
    await fireEvent.press(getByRole('button', { name: 'Excluir módulo' }));
    expect(getByText('Módulos (2)')).toBeTruthy();
    await unmount();

    // Curso inexistente
    const { getByText: getInexistente } = await renderComProvedores(
      <ModulosScreen navigation={nav} route={{ params: { cursoId: 'inexistente' } }} />
    );
    expect(getInexistente('Curso não encontrado')).toBeTruthy();

    alertSpy.mockRestore();
  });

  it('CategoriasScreen e CategoriaFormScreen criam, editam, validam duplicidade e bloqueiam exclusão em uso', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, botoes) => {
      botoes.find((b) => b.style === 'destructive').onPress();
    });
    const nav = criarNavegacaoMock();

    const { getByLabelText, getByText, unmount } = await renderComProvedores(
      <CategoriasScreen navigation={nav} />
    );

    await fireEvent.press(getByLabelText('Excluir Programação'));
    expect(getByText(/Altere a categoria desses cursos antes de excluir/)).toBeTruthy();

    await fireEvent.press(getByLabelText('Excluir Negócios'));
    expect(getByText('Categoria excluída.')).toBeTruthy();
    await unmount();

    const navForm = criarNavegacaoMock();
    const { getByLabelText: getLabelForm, getByRole: getRoleForm, getByText: getTextForm, unmount: unmountForm } =
      await renderComProvedores(<CategoriaFormScreen navigation={navForm} route={{ params: {} }} />);

    await fireEvent.changeText(getLabelForm('Nome, campo obrigatório'), 'Programação');
    await fireEvent.press(getRoleForm('button', { name: 'Criar categoria' }));
    expect(getTextForm(/Já existe uma categoria com este nome/)).toBeTruthy();

    await fireEvent.changeText(getLabelForm('Nome, campo obrigatório'), 'Segurança da Informação');
    await fireEvent.press(getRoleForm('button', { name: 'Criar categoria' }));
    expect(navForm.goBack).toHaveBeenCalledTimes(1);
    await unmountForm();

    const navEdit = criarNavegacaoMock();
    const { getByRole: getRoleEdit } = await renderComProvedores(
      <CategoriaFormScreen navigation={navEdit} route={{ params: { categoriaId: 'cat-1' } }} />
    );
    await fireEvent.press(getRoleEdit('button', { name: 'Salvar alterações' }));
    expect(navEdit.goBack).toHaveBeenCalledTimes(1);

    alertSpy.mockRestore();
  });

  it('UsuariosScreen e UsuarioFormScreen filtram perfis, validam cadastro e impedem exclusão com vínculos', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, botoes) => {
      botoes.find((b) => b.style === 'destructive').onPress();
    });
    const nav = criarNavegacaoMock();
    const { getByLabelText, getByText, unmount } = await renderComProvedores(
      <UsuariosScreen navigation={nav} />
    );

    await fireEvent.press(getByLabelText('Professor'));
    expect(getByText('2 pessoas')).toBeTruthy();

    await fireEvent.press(getByLabelText('Excluir Ana Ribeiro'));
    expect(getByText(/Troque o professor antes de excluir/)).toBeTruthy();

    // Administrador Fábio Correia não possui vínculos -> pode ser excluído
    await fireEvent.press(getByLabelText('Todos'));
    await fireEvent.press(getByLabelText('Excluir Fábio Correia'));
    expect(getByText('Pessoa excluída.')).toBeTruthy();
    await unmount();

    const navForm = criarNavegacaoMock();
    const { getByLabelText: getLabelForm, getByRole: getRoleForm, getByText: getTextForm, unmount: unmountForm } =
      await renderComProvedores(<UsuarioFormScreen navigation={navForm} route={{ params: {} }} />);

    await fireEvent.press(getRoleForm('button', { name: 'Cadastrar pessoa' }));
    expect(getTextForm(/Informe o nome completo/)).toBeTruthy();

    await fireEvent.changeText(getLabelForm('Nome completo, campo obrigatório'), 'Marina Lopes');
    await fireEvent.changeText(getLabelForm('E-mail, campo obrigatório'), 'marina@exemplo.com');
    await fireEvent.press(getRoleForm('button', { name: 'Cadastrar pessoa' }));
    expect(navForm.goBack).toHaveBeenCalledTimes(1);
    await unmountForm();

    const navEdit = criarNavegacaoMock();
    const { getByRole: getRoleEdit, getByText: getTextEdit } = await renderComProvedores(
      <UsuarioFormScreen navigation={navEdit} route={{ params: { usuarioId: 'usr-1' } }} />
    );

    // Ana é responsável por cursos: não pode virar Aluno
    await fireEvent.press(getRoleEdit('radio', { name: 'Aluno' }));
    await fireEvent.press(getRoleEdit('button', { name: 'Salvar alterações' }));
    expect(getTextEdit(/Ana Ribeiro é responsável por 2 curso\(s\)/)).toBeTruthy();
    expect(navEdit.goBack).not.toHaveBeenCalled();

    await fireEvent.press(getRoleEdit('radio', { name: 'Professor' }));
    await fireEvent.press(getRoleEdit('button', { name: 'Salvar alterações' }));
    expect(navEdit.goBack).toHaveBeenCalledTimes(1);

    alertSpy.mockRestore();
  });

  it('MatriculasScreen, MatriculaFormScreen e CertificadoScreen cobrem o ciclo completo de matrícula e certificação', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, botoes) => {
      botoes.find((b) => b.style === 'destructive').onPress();
    });
    const nav = criarNavegacaoMock();
    const { getByLabelText, getByText, unmount } = await renderComProvedores(
      <MatriculasScreen navigation={nav} />
    );

    await fireEvent.press(getByLabelText('Em andamento'));
    expect(getByText('2 matrículas')).toBeTruthy();

    await fireEvent.press(getByLabelText('Concluídas'));
    expect(getByText('2 matrículas')).toBeTruthy();

    await fireEvent.press(getByLabelText('A certificar'));
    expect(getByText('1 matrícula')).toBeTruthy();

    await fireEvent.press(getByLabelText('Todas'));
    await fireEvent.press(getByLabelText('Marcar como concluído para Diego Prado'));
    expect(getByText(/Diego Prado concluiu/)).toBeTruthy();
    await unmount();

    // Formulário de matrícula: bloqueia duplicidade e registra nova matrícula válida
    const navMat = criarNavegacaoMock();
    const { getByLabelText: getLabelMat, getByRole: getRoleMat, getByText: getTextMat, unmount: unmountMat } =
      await renderComProvedores(<MatriculaFormScreen navigation={navMat} />);

    await fireEvent.press(getLabelMat('React Native do zero'));
    await fireEvent.press(getLabelMat('Carla Menezes'));
    await fireEvent.press(getRoleMat('button', { name: 'Registrar matrícula' }));
    expect(getTextMat(/já está matriculado neste curso/)).toBeTruthy();

    await fireEvent.press(getLabelMat('Elisa Nunes'));
    await fireEvent.press(getRoleMat('button', { name: 'Registrar matrícula' }));
    expect(navMat.goBack).toHaveBeenCalledTimes(1);
    await unmountMat();

    // MatriculaFormScreen quando não há cursos publicados
    const { getByText: getTextSemCursos, unmount: unmountSemCursos } = await renderComProvedores(
      <MatriculaFormScreen navigation={navMat} />,
      { cursos: [] }
    );
    expect(getTextSemCursos('Ainda não é possível matricular')).toBeTruthy();
    await unmountSemCursos();

    // CertificadoScreen: mat-3 está concluída mas sem certificado emitido
    const navCert = criarNavegacaoMock();
    const { getByRole: getRoleCert, getByText: getTextCert, unmount: unmountCert } = await renderComProvedores(
      <CertificadoScreen navigation={navCert} route={{ params: { matriculaId: 'mat-3' } }} />
    );
    expect(getTextCert('Certificado ainda não emitido')).toBeTruthy();
    expect(getTextCert('A emissão marca a matrícula como certificada para liberar o compartilhamento.')).toBeTruthy();
    await fireEvent.press(getRoleCert('button', { name: 'Emitir certificado' }));
    expect(getTextCert('Certificado emitido e disponível')).toBeTruthy();
    expect(getTextCert(/^Emitido em \d{2}\/\d{2}\/\d{4}$/)).toBeTruthy();
    await fireEvent.press(getRoleCert('button', { name: 'Compartilhar certificado' }));
    await fireEvent.press(getRoleCert('button', { name: 'Registrar cópia no app' }));
    await unmountCert();

    // Certificado antigo (mat-1), emitido antes de a data ser gravada
    const { getByText: getTextAntigo, unmount: unmountAntigo } = await renderComProvedores(
      <CertificadoScreen navigation={navCert} route={{ params: { matriculaId: 'mat-1' } }} />
    );
    expect(getTextAntigo('Data de emissão não registrada')).toBeTruthy();
    await unmountAntigo();

    // CertificadoScreen com matrícula inexistente
    const { getByText: getCertVazio } = await renderComProvedores(
      <CertificadoScreen navigation={navCert} route={{ params: { matriculaId: 'inexistente' } }} />
    );
    expect(getCertVazio('Matrícula não encontrada')).toBeTruthy();
    alertSpy.mockRestore();
  });

  it('FinanceiroScreen alterna status de assinatura e registra pagamento pendente', async () => {
    const { getByLabelText, getByText, getAllByText } = await renderComProvedores(<FinanceiroScreen />);

    expect(getAllByText('Mensal').length).toBeGreaterThanOrEqual(1);
    expect(getAllByText('Anual').length).toBeGreaterThanOrEqual(1);

    await fireEvent.press(getByLabelText('Cancelar assinatura de Carla Menezes'));
    expect(getByText('Assinatura cancelada.')).toBeTruthy();

    await fireEvent.press(getByLabelText(/Registrar pagamento de/));
    expect(getByText('Pagamento registrado.')).toBeTruthy();
  });
});
