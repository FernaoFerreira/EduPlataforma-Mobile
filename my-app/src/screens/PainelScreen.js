import React, { useState, useEffect } from 'react';
import { View, Text, Alert, Platform } from 'react-native';
import Tela, { Grade } from '../components/Tela';
import { Trilha, CartaoMetrica } from '../components/Trilha';
import { Cartao, Etiqueta, TituloSecao } from '../components/Cartao';
import Botao from '../components/Botao';
import { useDados } from '../context/DadosContext';
import { useFeedback } from '../context/FeedbackContext';
import haptics from '../services/haptics';
import {
  vibrarDispositivo,
  listarCertificadosExportados,
  solicitarPermissao,
} from '../services/dispositivo';
import { formatarMoeda } from '../utils/formatadores';
import { espaco } from '../theme';
import { useEstilos, useTema } from '../theme/useTema';

export default function PainelScreen({ navigation }) {
  const estilos = useEstilos(criarEstilos);
  const { cores, tipografia } = useTema();
  const dados = useDados();
  const { mostrar } = useFeedback();

  const [documentosSalvos, setDocumentosSalvos] = useState([]);

  useEffect(() => {
    let montado = true;
    listarCertificadosExportados()
      .then((lista) => {
        if (montado) setDocumentosSalvos(lista);
      })
      .catch(() => {});
    return () => {
      montado = false;
    };
  }, []);

  const concluidas = dados.matriculas.filter((m) => m.concluida).length;
  const certificadosPendentes = dados.matriculas.filter(
    (m) => m.concluida && !m.certificadoEmitido
  ).length;
  const cursosPublicados = dados.cursos.filter((c) => c.publicado).length;

  const irPara = (aba, tela) =>
    navigation.navigate(aba, tela ? { screen: tela } : undefined);

  const sincronizar = async () => {
    mostrar('Sincronizando com o servidor...', 'info');
    const resultado = await dados.sincronizarComBackend();
    if (resultado.sucesso) {
      mostrar('Dados sincronizados com o servidor.', 'sucesso');
    } else if (resultado.pendentes > 0) {
      mostrar(`Sincronização incompleta: ${resultado.pendentes} alteração(ões) aguardando envio.`, 'erro');
    } else {
      mostrar('Falha ao sincronizar. Usando dados locais.', 'erro');
    }
  };

  const tentarRecusadasDeNovo = async () => {
    await dados.tentarFalhasNovamente();
    mostrar('Alterações recusadas voltaram para a fila de envio.', 'info');
  };

  const descartarRecusadas = () => {
    haptics.warning();
    Alert.alert(
      'Descartar alterações recusadas',
      'As alterações recusadas pelo servidor deixam de ser enviadas. Os dados deste aparelho não mudam agora, mas a próxima sincronização traz os dados do servidor.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Descartar',
          style: 'destructive',
          onPress: async () => {
            await dados.descartarFalhas();
            mostrar('Alterações recusadas descartadas.', 'info');
          },
        },
      ]
    );
  };

  const testarVibracao = () => {
    // Demonstração da Vibration API (Etapa 7); respeita a preferência global.
    if (vibrarDispositivo(200)) {
      mostrar('Feedback háptico (vibração) emitido com sucesso!', 'sucesso', { haptico: null });
    } else {
      mostrar('Feedback tátil desativado nas Configurações ou indisponível neste aparelho.', 'info');
    }
  };

  const testarPermissaoNotificacoes = async () => {
    // POST_NOTIFICATIONS só existe a partir do Android 13 (API 33); antes disso
    // as notificações são liberadas por padrão e não há diálogo a exibir.
    if (Platform.OS === 'android' && Platform.Version < 33) {
      mostrar('Neste Android as notificações são permitidas por padrão, sem pedido de permissão.', 'info');
      return;
    }
    mostrar('Verificando permissões nativas...', 'info');
    const resultado = await solicitarPermissao('notificacoes', {
      titulo: 'Permissão de Teste',
      mensagem: 'Esta verificação confirma se o app pode exibir notificações neste aparelho.',
    });
    if (resultado.concedida) {
      mostrar(resultado.mensagem, 'sucesso');
    } else {
      mostrar(resultado.mensagem, 'erro');
    }
  };

  return (
    <Tela>
      <Text style={estilos.saudacao} accessibilityRole="header">
        Visão geral da plataforma
      </Text>
      <Text style={estilos.subtitulo}>
        {dados.cursos.length} cursos cadastrados, {cursosPublicados} publicados.
      </Text>

      <Trilha
        etapas={[
          { nome: 'Categorias', total: dados.categorias.length, onPress: () => navigation.navigate('AbaCursos', { screen: 'Categorias', initial: false }) },
          { nome: 'Cursos', total: dados.cursos.length, onPress: () => irPara('AbaCursos', 'Cursos') },
          { nome: 'Módulos', total: dados.modulos.length, onPress: () => irPara('AbaCursos', 'Cursos') },
          { nome: 'Matrículas', total: dados.matriculas.length, onPress: () => irPara('AbaMatriculas', 'Matriculas') },
        ]}
      />

      <TituloSecao texto="Números" apoio="Toque em um cartão para abrir a área correspondente." />

      <Grade>
        <CartaoMetrica
          rotulo="Pessoas"
          valor={dados.usuarios.length}
          apoio={`${dados.alunos().length} alunos, ${dados.professores().length} professores`}
          onPress={() => irPara('AbaPessoas', 'Usuarios')}
          dica="Abre a lista de pessoas"
        />
        <CartaoMetrica
          rotulo="Conclusões"
          valor={concluidas}
          apoio={`de ${dados.matriculas.length} matrículas`}
          onPress={() => irPara('AbaMatriculas', 'Matriculas')}
          dica="Abre a lista de matrículas"
        />
        <CartaoMetrica
          rotulo="Receita confirmada"
          valor={formatarMoeda(dados.receitaConfirmada())}
          apoio={`${formatarMoeda(dados.receitaPendente())} pendentes`}
          onPress={() => irPara('AbaFinanceiro', 'Financeiro')}
          dica="Abre a área financeira"
        />
        <CartaoMetrica
          rotulo="Assinaturas ativas"
          valor={dados.assinaturas.filter((a) => a.ativa).length}
          apoio={`${dados.planos.length} planos disponíveis`}
          onPress={() => irPara('AbaFinanceiro', 'Financeiro')}
          dica="Abre a área financeira"
        />
      </Grade>

      {certificadosPendentes > 0 && (
        <>
          <TituloSecao texto="Precisa da sua atenção" />
          <Cartao faixa={cores.acento}>
            <View style={estilos.alertaTopo}>
              <Etiqueta texto="Certificados" tom="aviso" />
            </View>
            <Text style={[tipografia.corpo, estilos.alertaTexto]}>
              {certificadosPendentes}{' '}
              {certificadosPendentes === 1
                ? 'aluno concluiu um curso e ainda não recebeu o certificado.'
                : 'alunos concluíram cursos e ainda não receberam o certificado.'}
            </Text>
            <Botao
              titulo="Ver matrículas concluídas"
              variante="secundaria"
              onPress={() => irPara('AbaMatriculas', 'Matriculas')}
              dica="Abre a lista de matrículas para emitir os certificados"
            />
          </Cartao>
        </>
      )}

      <TituloSecao texto="Atalhos" />
      <View style={estilos.atalhos}>
        <Botao
          titulo="Cadastrar curso"
          onPress={() => navigation.navigate('AbaCursos', { screen: 'CursoForm', params: {} })}
          dica="Abre o formulário de novo curso"
        />
        <Botao
          titulo="Matricular aluno"
          variante="secundaria"
          onPress={() => navigation.navigate('AbaMatriculas', { screen: 'MatriculaForm' })}
          dica="Abre o formulário de nova matrícula"
        />
      </View>

      <TituloSecao
        texto="Conexão e dados"
        apoio="Status da integração com o backend e armazenamento local."
      />

      <Cartao faixa={dados.online ? cores.sucesso : cores.aviso}>
        <View style={estilos.persistenciaTopo}>
          <View style={{ flex: 1, paddingRight: espaco.sm }}>
            <Text style={tipografia.corpoForte}>
              {dados.online ? 'Conectado ao servidor' : 'Modo offline'}
            </Text>
            <Text style={tipografia.apoio}>
              {dados.online
                ? 'As operações são salvas no servidor e no dispositivo.'
                : 'Sem conexão com o servidor. As alterações ficam salvas neste aparelho e são enviadas quando a conexão voltar.'}
            </Text>
          </View>
          <Etiqueta
            texto={dados.online ? 'Online' : 'Offline'}
            tom={dados.online ? 'sucesso' : 'aviso'}
          />
        </View>
        <Text style={[tipografia.apoio, { marginBottom: espaco.sm }]}>
          Fonte de dados: {dados.fonteInicial === 'backend' ? 'Servidor (JSON Server)' : 'Armazenamento local (AsyncStorage)'}
        </Text>
        {dados.pendentes > 0 && (
          <Text style={[tipografia.apoio, { marginBottom: espaco.sm }]}>
            {dados.pendentes} alteração(ões) aguardando envio.
          </Text>
        )}
        {dados.falhas > 0 && (
          <View style={{ marginBottom: espaco.sm, gap: espaco.sm }}>
            <Text style={[tipografia.apoio, { color: cores.erro }]}>
              {dados.falhas} alteração(ões) recusadas pelo servidor
            </Text>
            <Botao
              titulo="Tentar enviar de novo"
              variante="secundaria"
              onPress={tentarRecusadasDeNovo}
              dica="Devolve as alterações recusadas para a fila de envio"
            />
            <Botao
              titulo="Descartar recusadas"
              variante="texto"
              onPress={descartarRecusadas}
              dica="Deixa de enviar as alterações recusadas pelo servidor"
            />
          </View>
        )}
        <Botao
          titulo="Sincronizar com servidor"
          variante="secundaria"
          onPress={sincronizar}
          dica="Envia as alterações pendentes e busca os dados mais recentes do servidor"
        />
      </Cartao>

      <Cartao faixa={cores.primaria} estilo={{ marginTop: espaco.md }}>
        <View style={estilos.persistenciaTopo}>
          <View style={{ flex: 1, paddingRight: espaco.sm }}>
            <Text style={tipografia.corpoForte}>Armazenamento no dispositivo</Text>
            <Text style={tipografia.apoio}>
              Suas alterações em cursos, pessoas e matrículas permanecem salvas após fechar e reabrir o app.
            </Text>
          </View>
          <Etiqueta texto="Ativo" tom="sucesso" />
        </View>
        <Botao
          titulo="Restaurar dados de exemplo"
          variante="secundaria"
          onPress={() => {
            haptics.warning();
            Alert.alert(
              'Restaurar dados de exemplo',
              'Deseja redefinir os dados deste aparelho para os registros de demonstração originais? As alterações feitas aqui, inclusive as que aguardam envio, serão descartadas. Com o servidor conectado, os dados do servidor voltam na próxima sincronização.',
              [
                { text: 'Cancelar', style: 'cancel' },
                {
                  text: 'Restaurar',
                  style: 'destructive',
                  onPress: async () => {
                    await dados.restaurarPadroes();
                    mostrar('Dados de exemplo restaurados.', 'info', { haptico: 'medium' });
                  },
                },
              ]
            );
          }}
          dica="Redefine o armazenamento para os dados iniciais"
        />
      </Cartao>

      <TituloSecao
        texto="Recursos nativos do dispositivo"
        apoio="Integração com Share API, sistema de arquivos, permissões e vibração tátil."
      />

      <Cartao faixa={cores.sucesso}>
        <View style={estilos.persistenciaTopo}>
          <View style={{ flex: 1, paddingRight: espaco.sm }}>
            <Text style={tipografia.corpoForte}>Compartilhamento e feedback tátil</Text>
            <Text style={tipografia.apoio}>
              O app utiliza o menu nativo do SO para compartilhar cursos e certificados, além de feedback háptico ao confirmar ações.
            </Text>
          </View>
          <Etiqueta texto="Nativo" tom="sucesso" />
        </View>

        <Text style={[tipografia.apoio, { marginBottom: espaco.md }]}>
          Cópias de certificados registradas no app: {documentosSalvos.length}.
        </Text>

        <View style={{ gap: espaco.sm }}>
          <Botao
            titulo="Testar feedback tátil (Vibração)"
            variante="secundaria"
            onPress={testarVibracao}
            dica="Aciona o motor de vibração nativo do aparelho"
          />
          <Botao
            titulo="Verificar permissão de notificações"
            variante="secundaria"
            onPress={testarPermissaoNotificacoes}
            dica="Solicita a autorização do sistema para exibir notificações"
          />
        </View>
      </Cartao>
    </Tela>
  );
}

const criarEstilos = ({ tipografia }) => ({
  saudacao: { ...tipografia.titulo, marginBottom: espaco.xs },
  subtitulo: { ...tipografia.apoio, marginBottom: espaco.lg },
  alertaTopo: { marginBottom: espaco.sm },
  alertaTexto: { marginBottom: espaco.md },
  atalhos: { gap: espaco.md, marginBottom: espaco.xl },
  persistenciaTopo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: espaco.md,
  },
});
