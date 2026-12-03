import {
  proximaOrdem,
  verificarExclusaoCategoria,
  verificarExclusaoUsuario,
  verificarTrocaPerfil,
  aplicarAlternanciaConclusao,
  aplicarEmissaoCertificado,
  calcularReceitas,
} from '../utils/regrasNegocio';

describe('regrasNegocio', () => {
  it('calcula a próxima ordem evitando colisões após exclusões intermediárias', () => {
    expect(proximaOrdem([])).toBe(1);
    expect(proximaOrdem(null)).toBe(1);
    expect(proximaOrdem([{ ordem: 1 }, { ordem: 4 }])).toBe(5);
  });

  it('bloqueia exclusão de categoria com cursos vinculados e libera quando vazia', () => {
    const cat = { id: 'cat-1', nome: 'Programação' };
    expect(verificarExclusaoCategoria(null, []).permitido).toBe(false);
    expect(verificarExclusaoCategoria(cat, [{ id: 'cur-1', categoriaId: 'cat-1' }])).toEqual({
      permitido: false,
      motivo: '"Programação" tem 1 curso(s). Altere a categoria desses cursos antes de excluir.',
    });
    expect(verificarExclusaoCategoria(cat, []).permitido).toBe(true);
  });

  it('bloqueia exclusão de usuário com cursos, matrículas ou assinaturas vinculadas', () => {
    const prof = { id: 'usr-1', nome: 'Ana' };
    const aluno = { id: 'usr-3', nome: 'Carla' };

    expect(verificarExclusaoUsuario(null).permitido).toBe(false);
    expect(
      verificarExclusaoUsuario(prof, { cursos: [{ id: 'c1', professorId: 'usr-1' }] }).permitido
    ).toBe(false);
    expect(
      verificarExclusaoUsuario(aluno, { matriculas: [{ id: 'm1', alunoId: 'usr-3' }] }).permitido
    ).toBe(false);
    expect(
      verificarExclusaoUsuario(aluno, { assinaturas: [{ id: 'a1', alunoId: 'usr-3' }] }).permitido
    ).toBe(false);
    expect(verificarExclusaoUsuario(aluno, { cursos: [], matriculas: [], assinaturas: [] }).permitido).toBe(true);
  });

  it('verificarTrocaPerfil bloqueia trocas que deixariam vínculos inválidos', () => {
    const prof = { id: 'usr-1', nome: 'Ana', perfil: 'Professor' };
    const aluno = { id: 'usr-3', nome: 'Bruno', perfil: 'Aluno' };
    const vinculos = {
      cursos: [{ id: 'c1', professorId: 'usr-1' }],
      matriculas: [{ id: 'm1', alunoId: 'usr-3' }],
      assinaturas: [],
    };

    expect(verificarTrocaPerfil(null, 'Aluno', vinculos).permitido).toBe(false);

    const profParaAluno = verificarTrocaPerfil(prof, 'Aluno', vinculos);
    expect(profParaAluno).toEqual({
      permitido: false,
      motivo: 'Ana é responsável por 1 curso(s). Troque o professor desses cursos antes de mudar o perfil.',
    });
    expect(verificarTrocaPerfil(prof, 'Administrador', vinculos).permitido).toBe(false);

    const alunoParaProf = verificarTrocaPerfil(aluno, 'Professor', vinculos);
    expect(alunoParaProf.permitido).toBe(false);
    expect(alunoParaProf.motivo).toMatch(/1 matrícula\(s\)/);

    const comAssinatura = verificarTrocaPerfil(aluno, 'Professor', {
      assinaturas: [{ id: 'a1', alunoId: 'usr-3' }],
    });
    expect(comAssinatura.permitido).toBe(false);
    expect(comAssinatura.motivo).toMatch(/assinatura/);
  });

  it('verificarTrocaPerfil permite manter o perfil ou trocar sem vínculos', () => {
    const prof = { id: 'usr-1', nome: 'Ana', perfil: 'Professor' };
    const aluno = { id: 'usr-3', nome: 'Bruno', perfil: 'Aluno' };
    const vinculos = {
      cursos: [{ id: 'c1', professorId: 'usr-1' }],
      matriculas: [{ id: 'm1', alunoId: 'usr-3' }],
      assinaturas: [{ id: 'a1', alunoId: 'usr-3' }],
    };

    expect(verificarTrocaPerfil(prof, 'Professor', vinculos)).toEqual({ permitido: true, motivo: null });
    expect(verificarTrocaPerfil(aluno, 'Aluno', vinculos).permitido).toBe(true);
    expect(verificarTrocaPerfil({ id: 'usr-9', nome: 'Caio', perfil: 'Aluno' }, 'Professor', vinculos).permitido).toBe(true);
    expect(verificarTrocaPerfil({ id: 'usr-8', nome: 'Dora', perfil: 'Professor' }, 'Aluno').permitido).toBe(true);
  });

  it('alterna conclusão invalidando certificado e data de emissão ao reabrir matrícula', () => {
    const inicial = [
      { id: 'mat-1', concluida: true, certificadoEmitido: true, dataEmissao: '2026-11-30' },
      { id: 'mat-2', concluida: false, certificadoEmitido: false },
    ];
    const aposReabrir = aplicarAlternanciaConclusao(inicial, 'mat-1');
    expect(aposReabrir[0]).toEqual({ id: 'mat-1', concluida: false, certificadoEmitido: false, dataEmissao: null });
    expect(aposReabrir[1]).toEqual(inicial[1]);

    const aposConcluir = aplicarAlternanciaConclusao(aposReabrir, 'mat-2');
    expect(aposConcluir[1]).toEqual({ id: 'mat-2', concluida: true, certificadoEmitido: false });
  });

  it('só emite certificado para matrícula existente e concluída', () => {
    const lista = [
      { id: 'mat-1', concluida: false, certificadoEmitido: false },
      { id: 'mat-2', concluida: true, certificadoEmitido: false },
    ];

    expect(aplicarEmissaoCertificado(lista, 'inexistente').emitido).toBe(false);

    const bloqueado = aplicarEmissaoCertificado(lista, 'mat-1');
    expect(bloqueado.emitido).toBe(false);
    expect(bloqueado.motivo).toMatch(/Conclua a matrícula/);

    const emitido = aplicarEmissaoCertificado(lista, 'mat-2', '2026-12-02');
    expect(emitido.emitido).toBe(true);
    expect(emitido.matriculas[1].certificadoEmitido).toBe(true);
    expect(emitido.matriculas[1].dataEmissao).toBe('2026-12-02');
    expect(lista[1].dataEmissao).toBeUndefined(); // não altera a lista original

    // Idempotência quando já emitido: mantém a data original
    const repetido = aplicarEmissaoCertificado(emitido.matriculas, 'mat-2', '2027-01-15');
    expect(repetido.emitido).toBe(true);
    expect(repetido.matriculas[1].dataEmissao).toBe('2026-12-02');
  });

  it('calcula receitas confirmada e pendente ignorando valores inválidos', () => {
    const pagamentos = [
      { id: 'p1', valor: 49.9, status: 'Pago' },
      { id: 'p2', valor: 479.0, status: 'Pago' },
      { id: 'p3', valor: 49.9, status: 'Pendente' },
      { id: 'p4', valor: -10, status: 'Pago' },
      { id: 'p5', valor: 'invalido', status: 'Pendente' },
    ];
    const receitas = calcularReceitas(pagamentos);
    expect(receitas.confirmada).toBeCloseTo(528.9);
    expect(receitas.pendente).toBeCloseTo(49.9);
  });
});
