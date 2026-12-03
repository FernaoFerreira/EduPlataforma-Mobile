import React from 'react';
import { Text, Alert, Platform } from 'react-native';
import Tela from '../components/Tela';
import { Cartao, TituloSecao, LinhaInfo } from '../components/Cartao';
import CampoSelecao from '../components/CampoSelecao';
import Interruptor from '../components/Interruptor';
import Botao from '../components/Botao';
import { useDados } from '../context/DadosContext';
import { useFeedback } from '../context/FeedbackContext';
import { usePreferencias } from '../context/PreferenciasContext';
import haptics, { configurarHaptics } from '../services/haptics';
import { espaco } from '../theme';
import { useEstilos } from '../theme/useTema';
import configuracaoApp from '../../app.json';

const OPCOES_TEMA = [
  { valor: 'claro', texto: 'Claro' },
  { valor: 'escuro', texto: 'Escuro' },
  { valor: 'sistema', texto: 'Automático' },
];

const NOMES_PLATAFORMA = { android: 'Android', ios: 'iOS', web: 'Web' };

function descreverTemaEmUso(modoTema, tema) {
  const nome = tema === 'escuro' ? 'escuro' : 'claro';
  return modoTema === 'sistema'
    ? `Seguindo o sistema: tema ${nome} em uso agora.`
    : `Tema ${nome} aplicado em todas as telas.`;
}

function versaoReactNative() {
  const v = Platform.constants?.reactNativeVersion;
  return v ? `${v.major}.${v.minor}.${v.patch}` : 'não disponível';
}

/**
 * Preferências globais do aplicativo.
 *
 * Tudo aqui lê e grava no PreferenciasContext, a fonte única de verdade das
 * preferências: a mudança vale na hora para todas as telas e fica salva no
 * dispositivo (AsyncStorage) para as próximas aberturas do app.
 */
export default function ConfiguracoesScreen() {
  const estilos = useEstilos(criarEstilos);
  const dados = useDados();
  const { mostrar } = useFeedback();
  const {
    tema,
    modoTema,
    definirTema,
    exibirBibliografia,
    alternarBibliografia,
    alunoAtivoId,
    definirAlunoAtivo,
    hapticsHabilitado,
    definirHaptics,
    redefinirPreferencias,
  } = usePreferencias();

  const opcoesAlunos = [
    { valor: '', texto: 'Nenhum' },
    ...dados.alunos().map((a) => ({ valor: a.id, texto: a.nome })),
  ];

  const escolherTema = (novoModo) => {
    if (novoModo === modoTema) return;
    definirTema(novoModo);
    const nome = OPCOES_TEMA.find((o) => o.valor === novoModo)?.texto ?? novoModo;
    mostrar(`Tema alterado para ${nome}.`, 'info');
  };

  const escolherAluno = (novoId) => {
    definirAlunoAtivo(novoId);
    const selecionado = dados.usuarioPorId(novoId);
    mostrar(selecionado ? `Aluno ativo: ${selecionado.nome}.` : 'Nenhum aluno ativo.', 'info');
  };

  const alternarHaptics = (ligar) => {
    definirHaptics(ligar);
    if (ligar) {
      // Liga já, sem esperar a renderização, para confirmar com uma vibração.
      configurarHaptics({ habilitado: true });
      haptics.success();
    }
    mostrar(ligar ? 'Feedback tátil ativado.' : 'Feedback tátil desativado.', 'info');
  };

  const confirmarRedefinicao = () => {
    haptics.warning();
    Alert.alert(
      'Restaurar preferências',
      'O tema volta para Claro, as referências bibliográficas voltam a ser exibidas, o feedback tátil é ligado e o aluno ativo é removido. Os dados cadastrados não são alterados.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Restaurar',
          style: 'destructive',
          onPress: async () => {
            await redefinirPreferencias();
            mostrar('Preferências restauradas.', 'info', { haptico: 'medium' });
          },
        },
      ]
    );
  };

  return (
    <Tela>
      <Text style={estilos.introducao}>
        As alterações valem imediatamente em todo o app e ficam salvas neste dispositivo.
      </Text>

      <TituloSecao texto="Aparência" />
      <Cartao>
        <CampoSelecao
          rotulo="Tema"
          opcoes={OPCOES_TEMA}
          valorSelecionado={modoTema}
          onSelecionar={escolherTema}
        />
        <Text style={estilos.apoioSemMargem} accessibilityLiveRegion="polite">
          {descreverTemaEmUso(modoTema, tema)}
          {modoTema === 'sistema'
            ? ' O app troca sozinho quando a aparência do aparelho mudar.'
            : ''}
        </Text>
      </Cartao>

      <TituloSecao
        texto="Preferências da aplicação"
        apoio="Comportamentos compartilhados entre as telas."
      />
      <Interruptor
        ligado={hapticsHabilitado}
        onAlternar={alternarHaptics}
        rotulo="Feedback tátil"
        dica="Liga ou desliga as vibrações curtas que confirmam ações no aplicativo"
        titulo="Feedback tátil"
        descricao={
          hapticsHabilitado
            ? 'Ativado: vibrações curtas confirmam seleções, cadastros, exclusões e erros.'
            : 'Desativado: nenhuma interação vibra o aparelho.'
        }
      />

      <Interruptor
        estilo={estilos.espacoAcima}
        ligado={exibirBibliografia}
        onAlternar={() => {
          alternarBibliografia();
          mostrar(`Referências externas ${exibirBibliografia ? 'ocultas' : 'exibidas'}.`, 'info');
        }}
        rotulo="Exibir bibliografia nos cursos"
        dica="Mostra ou oculta a busca de livros da Open Library na tela de detalhes do curso"
        titulo="Bibliografia nos cursos"
        descricao={
          exibirBibliografia
            ? 'Ativada: os detalhes do curso sugerem livros da Open Library.'
            : 'Desativada: a consulta à Open Library fica oculta.'
        }
      />

      <Cartao estilo={estilos.espacoAcima}>
        <CampoSelecao
          rotulo="Aluno ativo na sessão"
          opcoes={opcoesAlunos}
          valorSelecionado={alunoAtivoId || ''}
          onSelecionar={escolherAluno}
          mensagemVazia="Nenhum aluno cadastrado."
        />
        <Text style={estilos.apoioSemMargem}>
          Destaca as matrículas e os certificados do aluno escolhido.
        </Text>
      </Cartao>

      <Botao
        titulo="Restaurar preferências padrão"
        variante="perigo"
        onPress={confirmarRedefinicao}
        dica="Pede confirmação antes de voltar as preferências aos valores iniciais"
        estilo={estilos.espacoAcima}
      />

      <TituloSecao texto="Informações da aplicação" />
      <Cartao>
        <LinhaInfo rotulo="Aplicativo" valor={configuracaoApp.expo.name} />
        <LinhaInfo rotulo="Versão" valor={configuracaoApp.expo.version} />
        <LinhaInfo
          rotulo="Sistema"
          valor={`${NOMES_PLATAFORMA[Platform.OS] ?? Platform.OS} ${Platform.Version ?? ''}`.trim()}
        />
        <LinhaInfo rotulo="React Native" valor={versaoReactNative()} />
        <LinhaInfo
          rotulo="Origem dos dados"
          valor={dados.online ? 'Servidor (online)' : 'Dispositivo (offline)'}
          ultimo
        />
      </Cartao>
    </Tela>
  );
}

const criarEstilos = ({ tipografia }) => ({
  introducao: { ...tipografia.apoio, marginBottom: espaco.xs },
  apoioSemMargem: { ...tipografia.apoio, marginTop: -espaco.sm },
  espacoAcima: { marginTop: espaco.md },
});
