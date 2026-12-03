import React, { useState } from 'react';
import { View, Text } from 'react-native';
import Tela from '../components/Tela';
import CampoTexto from '../components/CampoTexto';
import CampoSelecao from '../components/CampoSelecao';
import Botao from '../components/Botao';
import Interruptor from '../components/Interruptor';
import { TituloSecao } from '../components/Cartao';
import { useDados } from '../context/DadosContext';
import { useFeedback } from '../context/FeedbackContext';
import { validarCurso } from '../utils/validadores';
import { espaco } from '../theme';
import { useEstilos, useTema } from '../theme/useTema';

export default function CursoFormScreen({ navigation, route }) {
  const estilos = useEstilos(criarEstilos);
  const { cores } = useTema();
  const { cursoId } = route?.params ?? {};
  const dados = useDados();
  const { mostrar } = useFeedback();

  const cursoExistente = cursoId ? dados.cursoPorId(cursoId) : null;
  const edicao = !!cursoExistente;

  const [form, setForm] = useState({
    titulo: cursoExistente?.titulo ?? '',
    descricao: cursoExistente?.descricao ?? '',
    categoriaId: cursoExistente?.categoriaId ?? null,
    professorId: cursoExistente?.professorId ?? null,
    cargaHoraria: cursoExistente ? String(cursoExistente.cargaHoraria) : '',
    preco: cursoExistente ? String(cursoExistente.preco) : '',
    publicado: cursoExistente?.publicado ?? false,
  });
  const [erros, setErros] = useState({});
  const [salvando, setSalvando] = useState(false);

  const campo = (chave) => (valor) => {
    setForm((atual) => ({ ...atual, [chave]: valor }));
    if (erros[chave]) setErros((atual) => ({ ...atual, [chave]: null }));
  };

  const professores = dados.professores();

  const salvar = () => {
    const resultado = validarCurso(form, {
      categorias: dados.categorias,
      professores,
    });
    setErros(resultado.erros);

    if (!resultado.valido) {
      mostrar('Verifique os campos destacados.', 'erro');
      return;
    }
    setSalvando(true);

    if (edicao) dados.crudCursos.atualizar(cursoId, resultado.dados);
    else dados.crudCursos.criar(resultado.dados);

    setSalvando(false);
    mostrar(edicao ? 'Curso atualizado.' : 'Curso cadastrado.');
    navigation.goBack();
  };

  return (
    <Tela>
      <Text style={estilos.instrucao}>
        Campos marcados com <Text style={{ color: cores.erro }}>*</Text> são obrigatórios.
      </Text>

      <CampoTexto
        rotulo="Título"
        valor={form.titulo}
        onChangeText={campo('titulo')}
        placeholder="Ex.: Introdução a bancos de dados"
        erro={erros.titulo}
        obrigatorio
        autoCapitalize="sentences"
      />

      <CampoTexto
        rotulo="Descrição"
        valor={form.descricao}
        onChangeText={campo('descricao')}
        placeholder="O que o aluno vai aprender"
        multilinha
        ajuda="Aparece na listagem e na tela do curso."
      />

      <CampoSelecao
        rotulo="Categoria"
        opcoes={dados.categorias.map((c) => ({ valor: c.id, texto: c.nome }))}
        valorSelecionado={form.categoriaId}
        onSelecionar={campo('categoriaId')}
        erro={erros.categoriaId}
        obrigatorio
        mensagemVazia="Cadastre uma categoria antes de criar o curso."
      />

      <CampoSelecao
        rotulo="Professor responsável"
        opcoes={professores.map((p) => ({ valor: p.id, texto: p.nome }))}
        valorSelecionado={form.professorId}
        onSelecionar={campo('professorId')}
        erro={erros.professorId}
        obrigatorio
        mensagemVazia="Cadastre uma pessoa com perfil Professor antes de criar o curso."
      />

      <CampoTexto
        rotulo="Carga horária (horas)"
        valor={form.cargaHoraria}
        onChangeText={campo('cargaHoraria')}
        placeholder="40"
        keyboardType="number-pad"
        erro={erros.cargaHoraria}
        obrigatorio
      />

      <CampoTexto
        rotulo="Preço (R$)"
        valor={form.preco}
        onChangeText={campo('preco')}
        placeholder="199,90"
        keyboardType="decimal-pad"
        erro={erros.preco}
        obrigatorio
      />

      <TituloSecao texto="Publicação" />
      <Interruptor
        ligado={form.publicado}
        onAlternar={campo('publicado')}
        rotulo="Curso publicado"
        dica="Cursos em rascunho não aparecem para os alunos"
        titulo={form.publicado ? 'Publicado' : 'Rascunho'}
        descricao={
          form.publicado
            ? 'Visível no catálogo e aberto a matrículas.'
            : 'Só aparece para a administração.'
        }
      />

      <View style={estilos.acoes}>
        <Botao
          titulo={edicao ? 'Salvar alterações' : 'Cadastrar curso'}
          onPress={salvar}
          carregando={salvando}
          tamanho="grande"
          dica={edicao ? 'Grava as alterações e volta para a lista' : 'Cria o curso e volta para a lista'}
        />
        <Botao
          titulo="Cancelar"
          variante="texto"
          onPress={() => navigation.goBack()}
          dica="Descarta o preenchimento e volta para a tela anterior"
        />
      </View>
    </Tela>
  );
}

const criarEstilos = ({ tipografia }) => ({
  instrucao: { ...tipografia.apoio, marginBottom: espaco.lg },
  acoes: { gap: espaco.sm, marginTop: espaco.xl, marginBottom: espaco.xl },
});
