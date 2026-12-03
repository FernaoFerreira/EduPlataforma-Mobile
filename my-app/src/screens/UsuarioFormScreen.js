import React, { useState } from 'react';
import { View, StyleSheet } from 'react-native';
import Tela from '../components/Tela';
import CampoTexto from '../components/CampoTexto';
import CampoSelecao from '../components/CampoSelecao';
import Botao from '../components/Botao';
import { useDados } from '../context/DadosContext';
import { useFeedback } from '../context/FeedbackContext';
import { validarUsuario, PERFIS_USUARIO } from '../utils/validadores';
import { verificarTrocaPerfil } from '../utils/regrasNegocio';
import { espaco } from '../theme';

export default function UsuarioFormScreen({ navigation, route }) {
  const { usuarioId } = route?.params ?? {};
  const dados = useDados();
  const { mostrar } = useFeedback();

  const existente = usuarioId ? dados.usuarioPorId(usuarioId) : null;
  const edicao = !!existente;

  const [form, setForm] = useState({
    nome: existente?.nome ?? '',
    email: existente?.email ?? '',
    perfil: existente?.perfil ?? 'Aluno',
  });
  const [erros, setErros] = useState({});

  const campo = (chave) => (valor) => {
    setForm((a) => ({ ...a, [chave]: valor }));
    if (erros[chave]) setErros((a) => ({ ...a, [chave]: null }));
  };

  const salvar = () => {
    const resultado = validarUsuario(form, dados.usuarios, usuarioId);
    setErros(resultado.erros);
    if (!resultado.valido) {
      mostrar('Verifique os campos destacados.', 'erro');
      return;
    }

    if (edicao) {
      const troca = verificarTrocaPerfil(existente, resultado.dados.perfil, {
        cursos: dados.cursos,
        matriculas: dados.matriculas,
        assinaturas: dados.assinaturas,
      });
      if (!troca.permitido) {
        mostrar(troca.motivo, 'erro');
        return;
      }
    }

    if (edicao) dados.crudUsuarios.atualizar(usuarioId, resultado.dados);
    else dados.crudUsuarios.criar(resultado.dados);

    mostrar(edicao ? 'Cadastro atualizado.' : 'Pessoa cadastrada.');
    navigation.goBack();
  };

  return (
    <Tela>
      <CampoTexto
        rotulo="Nome completo"
        valor={form.nome}
        onChangeText={campo('nome')}
        placeholder="Ex.: Ana Ribeiro"
        erro={erros.nome}
        obrigatorio
        autoCapitalize="words"
      />
      <CampoTexto
        rotulo="E-mail"
        valor={form.email}
        onChangeText={campo('email')}
        placeholder="nome@dominio.com"
        erro={erros.email}
        obrigatorio
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
      />
      <CampoSelecao
        rotulo="Perfil"
        opcoes={PERFIS_USUARIO.map((p) => ({ valor: p, texto: p }))}
        valorSelecionado={form.perfil}
        onSelecionar={campo('perfil')}
        erro={erros.perfil}
        obrigatorio
      />
      <View style={estilos.acoes}>
        <Botao titulo={edicao ? 'Salvar alterações' : 'Cadastrar pessoa'} onPress={salvar} tamanho="grande" />
        <Botao titulo="Cancelar" variante="texto" onPress={() => navigation.goBack()} />
      </View>
    </Tela>
  );
}

const estilos = StyleSheet.create({
  acoes: { gap: espaco.sm, marginTop: espaco.lg },
});
