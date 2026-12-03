import React, { useState } from 'react';
import { View, Text } from 'react-native';
import Tela from '../components/Tela';
import LinhaLista from '../components/LinhaLista';
import { Etiqueta, EstadoVazio } from '../components/Cartao';
import CampoSelecao from '../components/CampoSelecao';
import Botao from '../components/Botao';
import BotaoFlutuante from '../components/BotaoFlutuante';
import { useDados } from '../context/DadosContext';
import { useFeedback } from '../context/FeedbackContext';
import { PERFIS_USUARIO } from '../utils/validadores';
import { espaco } from '../theme';
import { useEstilos } from '../theme/useTema';

const TONS = { Administrador: 'info', Professor: 'aviso', Aluno: 'neutro' };

export default function UsuariosScreen({ navigation }) {
  const estilos = useEstilos(criarEstilos);
  const dados = useDados();
  const { mostrar } = useFeedback();
  const [filtro, setFiltro] = useState('Todos');

  const visiveis = filtro === 'Todos'
    ? dados.usuarios
    : dados.usuarios.filter((u) => u.perfil === filtro);

  const excluir = (usuario) => {
    const resultado = dados.excluirUsuario(usuario.id);
    if (!resultado.ok) {
      mostrar(resultado.motivo, 'erro');
      return;
    }
    mostrar('Pessoa excluída.', 'info', { haptico: 'medium' });
  };

  return (
    <View style={{ flex: 1 }}>
      <Tela>
        <CampoSelecao
          rotulo="Filtrar por perfil"
          opcoes={['Todos', ...PERFIS_USUARIO].map((p) => ({ valor: p, texto: p }))}
          valorSelecionado={filtro}
          onSelecionar={setFiltro}
        />

        <Text style={estilos.contagem} accessibilityLiveRegion="polite">
          {visiveis.length} {visiveis.length === 1 ? 'pessoa' : 'pessoas'}
        </Text>

        {visiveis.length === 0 ? (
          <EstadoVazio
            titulo="Nenhuma pessoa neste perfil"
            descricao="Escolha outro filtro ou cadastre uma nova pessoa."
          >
            <Botao titulo="Ver todos" variante="secundaria" onPress={() => setFiltro('Todos')} />
          </EstadoVazio>
        ) : (
          visiveis.map((usuario) => (
            <LinhaLista
              key={usuario.id}
              titulo={usuario.nome}
              descricao={usuario.email}
              etiquetas={[<Etiqueta key="p" texto={usuario.perfil} tom={TONS[usuario.perfil]} />]}
              onEditar={() => navigation.navigate('UsuarioForm', { usuarioId: usuario.id })}
              onExcluir={() => excluir(usuario)}
            />
          ))
        )}
      </Tela>

      <BotaoFlutuante
        titulo="Nova pessoa"
        onPress={() => navigation.navigate('UsuarioForm', {})}
        dica="Abre o formulário de cadastro de pessoa"
      />
    </View>
  );
}

const criarEstilos = ({ tipografia }) => ({
  contagem: { ...tipografia.apoio, marginBottom: espaco.md },
});
