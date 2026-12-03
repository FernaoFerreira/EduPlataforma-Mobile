/**
 * Regras de negócio e integridade referencial da plataforma.
 *
 * Mantém a consistência das operações CRUD, exclusões com vínculos,
 * hierarquia curso → módulo → aula, conclusão de matrículas, emissão
 * de certificados e cálculos financeiros.
 */

export function proximaOrdem(itens = []) {
  if (!Array.isArray(itens) || itens.length === 0) return 1;
  const maior = itens.reduce((max, item) => {
    const ordem = Number(item?.ordem);
    return Number.isFinite(ordem) && ordem > max ? ordem : max;
  }, 0);
  return maior + 1;
}

export function verificarExclusaoCategoria(categoria, cursos = []) {
  if (!categoria) {
    return { permitido: false, motivo: 'Categoria não encontrada.' };
  }
  const vinculados = cursos.filter((c) => c.categoriaId === categoria.id).length;
  if (vinculados > 0) {
    return {
      permitido: false,
      motivo: `"${categoria.nome}" tem ${vinculados} curso(s). Altere a categoria desses cursos antes de excluir.`,
    };
  }
  return { permitido: true, motivo: null };
}

export function verificarExclusaoUsuario(usuario, { cursos = [], matriculas = [], assinaturas = [] } = {}) {
  if (!usuario) {
    return { permitido: false, motivo: 'Pessoa não encontrada.' };
  }

  const totalCursos = cursos.filter((c) => c.professorId === usuario.id).length;
  if (totalCursos > 0) {
    return {
      permitido: false,
      motivo: `${usuario.nome} é responsável por ${totalCursos} curso(s). Troque o professor antes de excluir.`,
    };
  }

  const totalMatriculas = matriculas.filter((m) => m.alunoId === usuario.id).length;
  if (totalMatriculas > 0) {
    return {
      permitido: false,
      motivo: `${usuario.nome} tem ${totalMatriculas} matrícula(s). Cancele-as antes de excluir.`,
    };
  }

  const totalAssinaturas = assinaturas.filter((a) => a.alunoId === usuario.id).length;
  if (totalAssinaturas > 0) {
    return {
      permitido: false,
      motivo: `${usuario.nome} possui ${totalAssinaturas} assinatura(s) registrada(s) no financeiro.`,
    };
  }

  return { permitido: true, motivo: null };
}

/**
 * Verifica se a pessoa pode trocar de perfil sem deixar vínculos inválidos:
 * cursos exigem um Professor responsável; matrículas e assinaturas exigem um Aluno.
 */
export function verificarTrocaPerfil(usuario, novoPerfil, { cursos = [], matriculas = [], assinaturas = [] } = {}) {
  if (!usuario) {
    return { permitido: false, motivo: 'Pessoa não encontrada.' };
  }
  if (novoPerfil === usuario.perfil) {
    return { permitido: true, motivo: null };
  }

  if (novoPerfil !== 'Professor') {
    const totalCursos = cursos.filter((c) => c.professorId === usuario.id).length;
    if (totalCursos > 0) {
      return {
        permitido: false,
        motivo: `${usuario.nome} é responsável por ${totalCursos} curso(s). Troque o professor desses cursos antes de mudar o perfil.`,
      };
    }
  }

  if (novoPerfil !== 'Aluno') {
    const totalMatriculas = matriculas.filter((m) => m.alunoId === usuario.id).length;
    if (totalMatriculas > 0) {
      return {
        permitido: false,
        motivo: `${usuario.nome} tem ${totalMatriculas} matrícula(s). Cancele-as antes de mudar o perfil.`,
      };
    }

    const totalAssinaturas = assinaturas.filter((a) => a.alunoId === usuario.id).length;
    if (totalAssinaturas > 0) {
      return {
        permitido: false,
        motivo: `${usuario.nome} possui ${totalAssinaturas} assinatura(s) registrada(s) no financeiro. Não é possível mudar o perfil.`,
      };
    }
  }

  return { permitido: true, motivo: null };
}

export function aplicarAlternanciaConclusao(matriculas = [], matriculaId) {
  return matriculas.map((m) => {
    if (m.id !== matriculaId) return m;
    const concluida = !m.concluida;
    // Desfazer a conclusão invalida o certificado emitido e sua data.
    if (!concluida) {
      return { ...m, concluida, certificadoEmitido: false, dataEmissao: null };
    }
    return { ...m, concluida, certificadoEmitido: Boolean(m.certificadoEmitido) };
  });
}

/**
 * Marca o certificado como emitido e grava a data de emissão.
 * @param {string} dataEmissao - Data no formato YYYY-MM-DD (informada por quem chama, para manter a função pura)
 */
export function aplicarEmissaoCertificado(matriculas = [], matriculaId, dataEmissao = null) {
  const alvo = matriculas.find((m) => m.id === matriculaId);
  if (!alvo) {
    return { matriculas, emitido: false, motivo: 'Matrícula não encontrada.' };
  }
  if (!alvo.concluida) {
    return {
      matriculas,
      emitido: false,
      motivo: 'Conclua a matrícula antes de emitir o certificado.',
    };
  }
  if (alvo.certificadoEmitido) {
    return { matriculas, emitido: true, motivo: null };
  }

  const atualizadas = matriculas.map((m) =>
    m.id === matriculaId ? { ...m, certificadoEmitido: true, dataEmissao } : m
  );
  return { matriculas: atualizadas, emitido: true, motivo: null };
}

export function calcularReceitas(pagamentos = []) {
  return pagamentos.reduce(
    (acumulado, pagamento) => {
      const valor = Number(pagamento?.valor);
      if (!Number.isFinite(valor) || valor < 0) return acumulado;
      if (pagamento.status === 'Pago') {
        return { ...acumulado, confirmada: acumulado.confirmada + valor };
      }
      return { ...acumulado, pendente: acumulado.pendente + valor };
    },
    { confirmada: 0, pendente: 0 }
  );
}
