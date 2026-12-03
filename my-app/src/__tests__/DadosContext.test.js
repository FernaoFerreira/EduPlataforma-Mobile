import React from 'react';
import { Text } from 'react-native';
import { render, act } from '@testing-library/react-native';
import { DadosProvider, useDados } from '../context/DadosContext';
import { hojeIso } from '../utils/financeiro';

async function capturarContexto(dadosIniciais = {}) {
  let referencia = null;
  function Consumidor() {
    referencia = useDados();
    return <Text>ok</Text>;
  }
  await render(
    <DadosProvider dadosIniciais={dadosIniciais}>
      <Consumidor />
    </DadosProvider>
  );
  return () => referencia;
}

describe('DadosContext — CRUD, relacionamentos e regras de negócio', () => {
  it('lança erro explicativo quando useDados é usado fora de DadosProvider', async () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    function Orfao() {
      useDados();
      return null;
    }
    await expect(render(<Orfao />)).rejects.toThrow('useDados precisa estar dentro de <DadosProvider>.');
    spy.mockRestore();
  });

  it('executa CRUD de categorias e bloqueia exclusão quando há cursos vinculados', async () => {
    const obter = await capturarContexto();

    let nova;
    await act(async () => {
      nova = obter().crudCategorias.criar({ nome: 'Dados', descricao: 'Ciência de dados' });
    });
    expect(nova.id).toMatch(/^cat-/);
    expect(obter().categoriaPorId(nova.id).nome).toBe('Dados');

    // Protege contra sobrescrita acidental de id na atualização
    await act(async () => {
      obter().crudCategorias.atualizar(nova.id, { id: 'outro-id', nome: 'Dados e IA' });
    });
    expect(obter().categoriaPorId(nova.id).nome).toBe('Dados e IA');

    // Categoria cat-1 possui cursos vinculados no seed
    let bloqueio;
    await act(async () => {
      bloqueio = obter().excluirCategoria('cat-1');
    });
    expect(bloqueio.ok).toBe(false);
    expect(bloqueio.motivo).toMatch(/curso\(s\)/);
    expect(obter().categoriaPorId('cat-1')).toBeDefined();

    // Categoria recém-criada sem cursos pode ser excluída
    let remocao;
    await act(async () => {
      remocao = obter().excluirCategoria(nova.id);
    });
    expect(remocao.ok).toBe(true);
    expect(obter().categoriaPorId(nova.id)).toBeUndefined();
  });

  it('executa CRUD de cursos e remove em cascata módulos, aulas e matrículas vinculadas', async () => {
    const obter = await capturarContexto();

    let cursoCriado;
    await act(async () => {
      cursoCriado = obter().crudCursos.criar({
        titulo: 'Segurança Mobile',
        descricao: 'OWASP MASVS',
        categoriaId: 'cat-1',
        professorId: 'usr-1',
        cargaHoraria: 20,
        preco: 120,
        publicado: true,
      });
    });
    expect(obter().cursoPorId(cursoCriado.id).titulo).toBe('Segurança Mobile');
    expect(obter().cursosDaCategoria('cat-1').some((c) => c.id === cursoCriado.id)).toBe(true);

    await act(async () => {
      obter().crudCursos.atualizar(cursoCriado.id, { cargaHoraria: 30 });
    });
    expect(obter().cursoPorId(cursoCriado.id).cargaHoraria).toBe(30);

    // cur-1 tem módulos mod-1, mod-2, aulas aul-1..4 e matrículas mat-1, mat-2
    expect(obter().modulosDoCurso('cur-1').length).toBe(2);
    expect(obter().matriculasDoCurso('cur-1').length).toBe(2);

    await act(async () => {
      obter().removerCurso('cur-1');
    });
    expect(obter().cursoPorId('cur-1')).toBeUndefined();
    expect(obter().modulosDoCurso('cur-1')).toHaveLength(0);
    expect(obter().aulasDoModulo('mod-1')).toHaveLength(0);
    expect(obter().aulasDoModulo('mod-2')).toHaveLength(0);
    expect(obter().matriculasDoCurso('cur-1')).toHaveLength(0);
  });

  it('gerencia módulos e aulas ordenados e exclui aulas ao remover módulo', async () => {
    const obter = await capturarContexto();

    let mod;
    await act(async () => {
      mod = obter().crudModulos.criar({ cursoId: 'cur-2', titulo: 'SQL Avançado', ordem: 2 });
    });
    let a2;
    let a1;
    await act(async () => {
      a2 = obter().crudAulas.criar({ moduloId: mod.id, titulo: 'Índices', duracaoMin: 15, ordem: 2 });
      a1 = obter().crudAulas.criar({ moduloId: mod.id, titulo: 'Joins', duracaoMin: 20, ordem: 1 });
    });

    const aulasOrdenadas = obter().aulasDoModulo(mod.id);
    expect(aulasOrdenadas.map((a) => a.id)).toEqual([a1.id, a2.id]);

    await act(async () => {
      obter().crudAulas.remover(a2.id);
    });
    expect(obter().aulasDoModulo(mod.id)).toHaveLength(1);

    await act(async () => {
      obter().removerModulo(mod.id);
    });
    expect(obter().modulosDoCurso('cur-2').some((m) => m.id === mod.id)).toBe(false);
    expect(obter().aulasDoModulo(mod.id)).toHaveLength(0);
  });

  it('executa CRUD de pessoas e respeita vínculos com cursos, matrículas e assinaturas', async () => {
    const obter = await capturarContexto();

    expect(obter().professores().every((u) => u.perfil === 'Professor')).toBe(true);
    expect(obter().alunos().every((u) => u.perfil === 'Aluno')).toBe(true);

    // usr-1 é professora de cursos; usr-3 tem matrícula
    expect(obter().excluirUsuario('usr-1').ok).toBe(false);
    expect(obter().excluirUsuario('usr-3').ok).toBe(false);

    // Remover matrículas de usr-4 ainda mantém vínculo de assinatura ass-3
    await act(async () => {
      obter().crudMatriculas.remover('mat-2');
    });
    const bloqueioAssinatura = obter().excluirUsuario('usr-4');
    expect(bloqueioAssinatura.ok).toBe(false);
    expect(bloqueioAssinatura.motivo).toMatch(/assinatura/);

    let novoAluno;
    await act(async () => {
      novoAluno = obter().crudUsuarios.criar({
        nome: 'Helena Costa',
        email: 'helena@exemplo.com',
        perfil: 'Aluno',
      });
    });
    expect(obter().usuarioPorId(novoAluno.id).nome).toBe('Helena Costa');

    await act(async () => {
      obter().crudUsuarios.atualizar(novoAluno.id, { nome: 'Helena C. Silva' });
    });
    expect(obter().usuarioPorId(novoAluno.id).nome).toBe('Helena C. Silva');

    let exclusaoOk;
    await act(async () => {
      exclusaoOk = obter().crudUsuarios.remover(novoAluno.id);
    });
    expect(exclusaoOk.ok).toBe(true);
    expect(obter().usuarioPorId(novoAluno.id)).toBeUndefined();
  });

  it('controla matrículas, conclusão e emissão segura de certificados', async () => {
    const obter = await capturarContexto();

    // mat-2 está em andamento: não pode emitir certificado
    let tentativaInvalida;
    await act(async () => {
      tentativaInvalida = obter().emitirCertificado('mat-2');
    });
    expect(tentativaInvalida.ok).toBe(false);
    expect(obter().matriculas.find((m) => m.id === 'mat-2').certificadoEmitido).toBe(false);

    // Concluir mat-2 e então emitir certificado
    await act(async () => {
      obter().alternarConclusao('mat-2');
    });
    expect(obter().matriculas.find((m) => m.id === 'mat-2').concluida).toBe(true);

    let emissaoOk;
    await act(async () => {
      emissaoOk = obter().emitirCertificado('mat-2');
    });
    expect(emissaoOk.ok).toBe(true);
    expect(obter().matriculas.find((m) => m.id === 'mat-2').certificadoEmitido).toBe(true);
    expect(obter().matriculas.find((m) => m.id === 'mat-2').dataEmissao).toBe(hojeIso());

    // Desfazer conclusão invalida o certificado automaticamente
    await act(async () => {
      obter().alternarConclusao('mat-2');
    });
    const reaberta = obter().matriculas.find((m) => m.id === 'mat-2');
    expect(reaberta.concluida).toBe(false);
    expect(reaberta.certificadoEmitido).toBe(false);
    expect(reaberta.dataEmissao).toBeNull();
  });

  it('gerencia assinaturas, registro de pagamentos e cálculo de receitas', async () => {
    const obter = await capturarContexto();

    expect(obter().receitaConfirmada()).toBeCloseTo(528.9);
    expect(obter().receitaPendente()).toBeCloseTo(49.9);

    await act(async () => {
      obter().registrarPagamento('pag-3');
    });
    expect(obter().receitaConfirmada()).toBeCloseTo(578.8);
    expect(obter().receitaPendente()).toBeCloseTo(0);

    expect(obter().assinaturas.find((a) => a.id === 'ass-1').ativa).toBe(true);
    await act(async () => {
      obter().alternarAssinatura('ass-1');
    });
    expect(obter().assinaturas.find((a) => a.id === 'ass-1').ativa).toBe(false);
  });

  it('rejeita payloads inválidos em criar e ignora operações com id vazio', async () => {
    const obter = await capturarContexto();
    expect(() => obter().crudCursos.criar(null)).toThrow('Dados inválidos');

    const totalAntes = obter().cursos.length;
    await act(async () => {
      obter().crudCursos.atualizar('', { titulo: 'Nada' });
      obter().crudCursos.atualizar('cur-1', null);
      obter().crudModulos.remover('');
      obter().removerCurso('');
      obter().removerModulo('');
      obter().alternarConclusao('');
      obter().alternarAssinatura('');
      obter().registrarPagamento('');
    });
    expect(obter().cursos.length).toBe(totalAntes);
  });
});
