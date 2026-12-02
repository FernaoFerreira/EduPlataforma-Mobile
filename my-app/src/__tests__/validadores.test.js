import {
  LIMITES,
  sanitizarTexto,
  converterNumero,
  validarCategoria,
  validarCurso,
  validarUsuario,
  validarMatricula,
  validarModulo,
  validarAula,
} from '../utils/validadores';

describe('validadores', () => {
  describe('sanitizarTexto e converterNumero', () => {
    it('remove espaços e caracteres de controle e trata valores não textuais', () => {
      expect(sanitizarTexto('  Programação\u0000  ')).toBe('Programação');
      expect(sanitizarTexto(null)).toBe('');
      expect(sanitizarTexto(42)).toBe('');
    });

    it('converte números inteiros e decimais com ponto ou vírgula', () => {
      expect(converterNumero(40)).toBe(40);
      expect(converterNumero('199,90')).toBeCloseTo(199.9);
      expect(converterNumero(' 25.5 ')).toBeCloseTo(25.5);
      expect(Number.isNaN(converterNumero(''))).toBe(true);
      expect(Number.isNaN(converterNumero('abc'))).toBe(true);
      expect(Number.isNaN(converterNumero(null))).toBe(true);
      expect(Number.isNaN(converterNumero(Number.POSITIVE_INFINITY))).toBe(true);
    });
  });

  describe('validarCategoria', () => {
    const existentes = [{ id: 'cat-1', nome: 'Programação', descricao: 'Dev' }];

    it('aprova categoria válida e higieniza textos', () => {
      const res = validarCategoria({ nome: '  Dados  ', descricao: ' SQL e BI ' }, existentes);
      expect(res.valido).toBe(true);
      expect(res.dados).toEqual({ nome: 'Dados', descricao: 'SQL e BI' });
    });

    it('rejeita nome vazio, muito curto, acima do limite ou duplicado', () => {
      expect(validarCategoria({ nome: '   ' }, existentes).erros.nome).toBe('Informe o nome da categoria.');
      expect(validarCategoria({ nome: 'A' }, existentes).erros.nome).toMatch(/ao menos 2/);
      expect(validarCategoria({ nome: 'x'.repeat(LIMITES.nome + 1) }, existentes).valido).toBe(false);
      expect(validarCategoria({ nome: 'programação' }, existentes).erros.nome).toBe(
        'Já existe uma categoria com este nome.'
      );
      expect(
        validarCategoria({ nome: 'Programação', descricao: 'x'.repeat(LIMITES.descricao + 1) }, [], null).erros.descricao
      ).toMatch(/no máximo/);
    });

    it('permite manter o mesmo nome ao editar a própria categoria', () => {
      const res = validarCategoria({ nome: 'Programação', descricao: 'Atualizada' }, existentes, 'cat-1');
      expect(res.valido).toBe(true);
    });
  });

  describe('validarCurso', () => {
    const categorias = [{ id: 'cat-1', nome: 'Programação' }];
    const professores = [{ id: 'usr-1', nome: 'Ana', perfil: 'Professor' }];

    it('aprova curso válido inclusive gratuito (preço 0) e com vírgula decimal', () => {
      const res = validarCurso(
        {
          titulo: '  Arquitetura Mobile ',
          descricao: 'Boas práticas',
          categoriaId: 'cat-1',
          professorId: 'usr-1',
          cargaHoraria: '40',
          preco: '0',
          publicado: true,
        },
        { categorias, professores }
      );
      expect(res.valido).toBe(true);
      expect(res.dados).toEqual({
        titulo: 'Arquitetura Mobile',
        descricao: 'Boas práticas',
        categoriaId: 'cat-1',
        professorId: 'usr-1',
        cargaHoraria: 40,
        preco: 0,
        publicado: true,
      });
    });

    it('reporta erros detalhados para todos os campos inválidos', () => {
      const vazio = validarCurso({});
      expect(vazio.valido).toBe(false);
      expect(vazio.erros.titulo).toBe('Informe o título do curso.');
      expect(vazio.erros.categoriaId).toBe('Escolha uma categoria.');
      expect(vazio.erros.professorId).toBe('Escolha o professor responsável.');
      expect(vazio.erros.cargaHoraria).toBe('Informe a carga horária em horas.');
      expect(vazio.erros.preco).toBe('Informe o preço. Use 0 para cursos gratuitos.');

      const invalido = validarCurso(
        {
          titulo: 'Oi',
          descricao: 'd'.repeat(LIMITES.descricao + 1),
          categoriaId: 'cat-inexistente',
          professorId: 'usr-inexistente',
          cargaHoraria: '-5',
          preco: '-10',
        },
        { categorias, professores }
      );
      expect(invalido.erros.titulo).toMatch(/3 caracteres/);
      expect(invalido.erros.descricao).toMatch(/no máximo/);
      expect(invalido.erros.categoriaId).toMatch(/não é válida/);
      expect(invalido.erros.professorId).toMatch(/não é válido/);
      expect(invalido.erros.cargaHoraria).toMatch(/maior que zero/);
      expect(invalido.erros.preco).toMatch(/igual ou maior que zero/);

      const excessivo = validarCurso({
        titulo: 't'.repeat(LIMITES.titulo + 1),
        categoriaId: 'cat-1',
        professorId: 'usr-1',
        cargaHoraria: LIMITES.cargaHorariaMaxima + 1,
        preco: LIMITES.precoMaximo + 1,
      });
      expect(excessivo.valido).toBe(false);
      expect(excessivo.erros.titulo).toBeDefined();
      expect(excessivo.erros.cargaHoraria).toBeDefined();
      expect(excessivo.erros.preco).toBeDefined();
    });
  });

  describe('validarUsuario', () => {
    const usuarios = [{ id: 'usr-1', nome: 'Ana', email: 'ana@exemplo.com', perfil: 'Professor' }];

    it('aprova usuário válido e bloqueia e-mail duplicado ou perfil inválido', () => {
      const ok = validarUsuario(
        { nome: 'Carlos Silva', email: 'carlos@exemplo.com', perfil: 'Aluno' },
        usuarios
      );
      expect(ok.valido).toBe(true);

      const dup = validarUsuario(
        { nome: 'Outra Ana', email: 'ANA@EXEMPLO.COM', perfil: 'Aluno' },
        usuarios
      );
      expect(dup.valido).toBe(false);
      expect(dup.erros.email).toBe('Este e-mail já está cadastrado.');

      const edicaoPropria = validarUsuario(
        { nome: 'Ana Atualizada', email: 'ana@exemplo.com', perfil: 'Professor' },
        usuarios,
        'usr-1'
      );
      expect(edicaoPropria.valido).toBe(true);

      const invalido = validarUsuario({ nome: 'A', email: 'invalido', perfil: 'Visitante' }, usuarios);
      expect(invalido.valido).toBe(false);
      expect(invalido.erros.nome).toMatch(/2 caracteres/);
      expect(invalido.erros.email).toMatch(/e-mail válido/);
      expect(invalido.erros.perfil).toBe('Escolha um perfil válido.');

      const semDados = validarUsuario({}, usuarios);
      expect(semDados.erros.nome).toBe('Informe o nome completo.');
      expect(semDados.erros.email).toBe('Informe o e-mail.');

      const longo = validarUsuario(
        { nome: 'n'.repeat(LIMITES.nome + 1), email: 'ana@exemplo.com', perfil: 'Aluno' },
        []
      );
      expect(longo.erros.nome).toMatch(/no máximo/);
    });
  });

  describe('validarMatricula, validarModulo e validarAula', () => {
    const cursos = [
      { id: 'cur-1', titulo: 'React Native', publicado: true },
      { id: 'cur-2', titulo: 'Rascunho', publicado: false },
    ];
    const alunos = [{ id: 'usr-3', nome: 'Carla', perfil: 'Aluno' }];
    const matriculasExistentes = [{ id: 'mat-1', cursoId: 'cur-1', alunoId: 'usr-3' }];

    it('valida matrícula impedindo duplicidade, rascunho e campos vazios', () => {
      expect(validarMatricula({}).valido).toBe(false);
      expect(
        validarMatricula({ cursoId: 'cur-2', alunoId: 'usr-3' }, { cursos, alunos }).erros.curso
      ).toMatch(/publicados/);
      expect(
        validarMatricula({ cursoId: 'cur-999', alunoId: 'usr-999' }, { cursos, alunos }).valido
      ).toBe(false);
      expect(
        validarMatricula(
          { cursoId: 'cur-1', alunoId: 'usr-3' },
          { cursos, alunos, matriculasExistentes }
        ).erros.aluno
      ).toBe('Este aluno já está matriculado neste curso.');

      expect(
        validarMatricula({ cursoId: 'cur-1', alunoId: 'usr-3' }, { cursos, alunos, matriculasExistentes: [] }).valido
      ).toBe(true);
    });

    it('valida módulos e aulas', () => {
      expect(validarModulo({ titulo: '' }).valido).toBe(false);
      expect(validarModulo({ titulo: 'x'.repeat(LIMITES.titulo + 1) }).valido).toBe(false);
      expect(validarModulo({ titulo: ' Introdução ' })).toEqual({
        valido: true,
        erro: null,
        dados: { titulo: 'Introdução' },
      });

      expect(validarAula({ titulo: '' }).valido).toBe(false);
      expect(validarAula({ titulo: 'x'.repeat(LIMITES.titulo + 1) }).valido).toBe(false);
      expect(validarAula({ titulo: 'Aula 1', duracaoMin: 0 }).valido).toBe(false);
      expect(validarAula({ titulo: ' Aula 1 ' })).toEqual({
        valido: true,
        erro: null,
        dados: { titulo: 'Aula 1', duracaoMin: 10 },
      });
    });
  });
});
