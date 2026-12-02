/**
 * Funções puras de sanitização e validação de entradas dos formulários e entidades.
 *
 * Isolam as regras de validação da camada de apresentação, garantindo mensagens
 * claras, limites seguros e proteção contra estados inválidos.
 */

export const PERFIS_USUARIO = ['Administrador', 'Professor', 'Aluno'];

export const LIMITES = {
  titulo: 120,
  nome: 120,
  email: 160,
  descricao: 500,
  cargaHorariaMaxima: 10000,
  precoMaximo: 1000000,
};

const REGEX_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const REGEX_CONTROLE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

export function sanitizarTexto(valor) {
  if (typeof valor !== 'string') return '';
  return valor.replace(REGEX_CONTROLE, '').trim();
}

export function converterNumero(valor) {
  if (typeof valor === 'number') {
    return Number.isFinite(valor) ? valor : Number.NaN;
  }
  if (typeof valor !== 'string') return Number.NaN;
  const limpo = valor.trim().replace(',', '.');
  if (!limpo) return Number.NaN;
  const numero = Number(limpo);
  return Number.isFinite(numero) ? numero : Number.NaN;
}

export function validarCategoria(entrada = {}, categoriasExistentes = [], ignorarId = null) {
  const erros = {};
  const nome = sanitizarTexto(entrada.nome);
  const descricao = sanitizarTexto(entrada.descricao);

  if (!nome) {
    erros.nome = 'Informe o nome da categoria.';
  } else if (nome.length < 2) {
    erros.nome = 'O nome da categoria precisa ter ao menos 2 caracteres.';
  } else if (nome.length > LIMITES.nome) {
    erros.nome = `O nome da categoria deve ter no máximo ${LIMITES.nome} caracteres.`;
  } else if (
    Array.isArray(categoriasExistentes) &&
    categoriasExistentes.some(
      (c) => sanitizarTexto(c.nome).toLowerCase() === nome.toLowerCase() && c.id !== ignorarId
    )
  ) {
    erros.nome = 'Já existe uma categoria com este nome.';
  }

  if (descricao.length > LIMITES.descricao) {
    erros.descricao = `A descrição deve ter no máximo ${LIMITES.descricao} caracteres.`;
  }

  return {
    valido: Object.keys(erros).length === 0,
    erros,
    dados: { nome, descricao },
  };
}

export function validarCurso(entrada = {}, opcoes = {}) {
  const { categorias, professores } = opcoes;
  const erros = {};

  const titulo = sanitizarTexto(entrada.titulo);
  const descricao = sanitizarTexto(entrada.descricao);
  const categoriaId = entrada.categoriaId || null;
  const professorId = entrada.professorId || null;
  const textoCarga = typeof entrada.cargaHoraria === 'number'
    ? String(entrada.cargaHoraria)
    : sanitizarTexto(entrada.cargaHoraria);
  const textoPreco = typeof entrada.preco === 'number'
    ? String(entrada.preco)
    : sanitizarTexto(entrada.preco);

  if (!titulo) {
    erros.titulo = 'Informe o título do curso.';
  } else if (titulo.length < 3) {
    erros.titulo = 'O título precisa ter ao menos 3 caracteres.';
  } else if (titulo.length > LIMITES.titulo) {
    erros.titulo = `O título deve ter no máximo ${LIMITES.titulo} caracteres.`;
  }

  if (descricao.length > LIMITES.descricao) {
    erros.descricao = `A descrição deve ter no máximo ${LIMITES.descricao} caracteres.`;
  }

  if (!categoriaId) {
    erros.categoriaId = 'Escolha uma categoria.';
  } else if (Array.isArray(categorias) && !categorias.some((c) => c.id === categoriaId)) {
    erros.categoriaId = 'A categoria selecionada não é válida.';
  }

  if (!professorId) {
    erros.professorId = 'Escolha o professor responsável.';
  } else if (Array.isArray(professores) && !professores.some((p) => p.id === professorId)) {
    erros.professorId = 'O professor selecionado não é válido.';
  }

  const cargaHoraria = converterNumero(textoCarga);
  if (!textoCarga) {
    erros.cargaHoraria = 'Informe a carga horária em horas.';
  } else if (!Number.isFinite(cargaHoraria) || cargaHoraria <= 0) {
    erros.cargaHoraria = 'A carga horária deve ser um número maior que zero.';
  } else if (cargaHoraria > LIMITES.cargaHorariaMaxima) {
    erros.cargaHoraria = `A carga horária não pode exceder ${LIMITES.cargaHorariaMaxima} horas.`;
  }

  const preco = converterNumero(textoPreco);
  if (!textoPreco) {
    erros.preco = 'Informe o preço. Use 0 para cursos gratuitos.';
  } else if (!Number.isFinite(preco) || preco < 0) {
    erros.preco = 'O preço deve ser um número igual ou maior que zero.';
  } else if (preco > LIMITES.precoMaximo) {
    erros.preco = 'O preço informado excede o limite permitido.';
  }

  return {
    valido: Object.keys(erros).length === 0,
    erros,
    dados: {
      titulo,
      descricao,
      categoriaId,
      professorId,
      cargaHoraria: Number.isFinite(cargaHoraria) ? cargaHoraria : 0,
      preco: Number.isFinite(preco) ? preco : 0,
      publicado: Boolean(entrada.publicado),
    },
  };
}

export function validarUsuario(entrada = {}, usuariosExistentes = [], ignorarId = null) {
  const erros = {};
  const nome = sanitizarTexto(entrada.nome);
  const email = sanitizarTexto(entrada.email).toLowerCase();
  const perfil = entrada.perfil;

  if (!nome) {
    erros.nome = 'Informe o nome completo.';
  } else if (nome.length < 2) {
    erros.nome = 'O nome precisa ter ao menos 2 caracteres.';
  } else if (nome.length > LIMITES.nome) {
    erros.nome = `O nome deve ter no máximo ${LIMITES.nome} caracteres.`;
  }

  if (!email) {
    erros.email = 'Informe o e-mail.';
  } else if (email.length > LIMITES.email || !REGEX_EMAIL.test(email)) {
    erros.email = 'Use um e-mail válido, como nome@dominio.com.';
  } else if (
    Array.isArray(usuariosExistentes) &&
    usuariosExistentes.some(
      (u) => sanitizarTexto(u.email).toLowerCase() === email && u.id !== ignorarId
    )
  ) {
    erros.email = 'Este e-mail já está cadastrado.';
  }

  if (!PERFIS_USUARIO.includes(perfil)) {
    erros.perfil = 'Escolha um perfil válido.';
  }

  return {
    valido: Object.keys(erros).length === 0,
    erros,
    dados: {
      nome,
      email: sanitizarTexto(entrada.email),
      perfil: PERFIS_USUARIO.includes(perfil) ? perfil : 'Aluno',
    },
  };
}

export function validarMatricula(entrada = {}, contexto = {}) {
  const { cursos, alunos, matriculasExistentes = [] } = contexto;
  const erros = {};
  const cursoId = entrada.cursoId || null;
  const alunoId = entrada.alunoId || null;

  if (!cursoId) {
    erros.curso = 'Escolha o curso.';
  } else if (Array.isArray(cursos)) {
    const curso = cursos.find((c) => c.id === cursoId);
    if (!curso) {
      erros.curso = 'O curso selecionado não foi encontrado.';
    } else if (!curso.publicado) {
      erros.curso = 'Apenas cursos publicados aceitam novas matrículas.';
    }
  }

  if (!alunoId) {
    erros.aluno = 'Escolha o aluno.';
  } else if (Array.isArray(alunos) && !alunos.some((a) => a.id === alunoId)) {
    erros.aluno = 'O aluno selecionado não foi encontrado.';
  }

  if (!erros.curso && !erros.aluno) {
    const jaExiste = matriculasExistentes.some(
      (m) => m.cursoId === cursoId && m.alunoId === alunoId
    );
    if (jaExiste) {
      erros.aluno = 'Este aluno já está matriculado neste curso.';
    }
  }

  return {
    valido: Object.keys(erros).length === 0,
    erros,
    dados: { cursoId, alunoId },
  };
}

export function validarModulo(entrada = {}) {
  const titulo = sanitizarTexto(entrada.titulo);
  if (!titulo) {
    return { valido: false, erro: 'Informe o título do módulo.', dados: { titulo: '' } };
  }
  if (titulo.length > LIMITES.titulo) {
    return {
      valido: false,
      erro: `O título do módulo deve ter no máximo ${LIMITES.titulo} caracteres.`,
      dados: { titulo },
    };
  }
  return { valido: true, erro: null, dados: { titulo } };
}

export function validarAula(entrada = {}) {
  const titulo = sanitizarTexto(entrada.titulo);
  const duracao = entrada.duracaoMin === undefined ? 10 : converterNumero(entrada.duracaoMin);

  if (!titulo) {
    return { valido: false, erro: 'Informe o título da aula.', dados: { titulo: '', duracaoMin: 10 } };
  }
  if (titulo.length > LIMITES.titulo) {
    return {
      valido: false,
      erro: `O título da aula deve ter no máximo ${LIMITES.titulo} caracteres.`,
      dados: { titulo, duracaoMin: 10 },
    };
  }
  if (!Number.isFinite(duracao) || duracao <= 0) {
    return {
      valido: false,
      erro: 'A duração da aula deve ser maior que zero.',
      dados: { titulo, duracaoMin: 10 },
    };
  }

  return { valido: true, erro: null, dados: { titulo, duracaoMin: duracao } };
}
