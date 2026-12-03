import React, { useState } from 'react';
import { View, Text } from 'react-native';
import Tela from '../components/Tela';
import { Cartao, Etiqueta, EstadoVazio } from '../components/Cartao';
import Botao from '../components/Botao';
import { useDados } from '../context/DadosContext';
import { useFeedback } from '../context/FeedbackContext';
import { usePreferencias } from '../context/PreferenciasContext';
import { compartilharCertificado, exportarCertificadoLocal } from '../services/dispositivo';
import { formatarData } from '../utils/formatadores';
import { espaco, raio } from '../theme';
import { useEstilos, useTema } from '../theme/useTema';

/**
 * Tela apresentada como modal: é uma tarefa pontual, que termina e devolve o
 * usuário exatamente ao ponto de onde saiu. O modal reforça essa natureza e
 * traz o gesto de arrastar para baixo além do botão "Fechar".
 */
export default function CertificadoScreen({ navigation, route }) {
  const estilos = useEstilos(criarEstilos);
  const { tipografia } = useTema();
  const { matriculaId } = route?.params ?? {};
  const dados = useDados();
  const { mostrar } = useFeedback();
  const { alunoAtivoId } = usePreferencias();

  const [compartilhando, setCompartilhando] = useState(false);
  const [exportando, setExportando] = useState(false);

  const matricula = dados.matriculas.find((m) => m.id === matriculaId);

  if (!matricula) {
    return (
      <Tela>
        <EstadoVazio titulo="Matrícula não encontrada" descricao="Este registro foi removido.">
          <Botao titulo="Fechar" onPress={() => navigation.goBack()} />
        </EstadoVazio>
      </Tela>
    );
  }

  const aluno = dados.usuarioPorId(matricula.alunoId);
  const curso = dados.cursoPorId(matricula.cursoId);
  const professor = curso ? dados.usuarioPorId(curso.professorId) : null;
  const ehAlunoAtivo = Boolean(alunoAtivoId && alunoAtivoId === matricula.alunoId);

  const emitir = () => {
    const resultado = dados.emitirCertificado(matricula.id);
    if (!resultado.ok) {
      mostrar(resultado.motivo, 'erro');
      return;
    }
    mostrar('Certificado emitido.');
  };

  const handleCompartilhar = async () => {
    setCompartilhando(true);
    mostrar('Preparando compartilhamento...', 'info');
    try {
      const resultado = await compartilharCertificado({ aluno, curso, matricula, professor });
      if (resultado.sucesso) {
        mostrar(resultado.mensagem, 'sucesso');
      } else if (resultado.acao === 'cancelado') {
        mostrar('Compartilhamento cancelado.', 'info');
      } else {
        mostrar(resultado.mensagem || 'Não foi possível compartilhar.', 'erro');
      }
    } catch (erro) {
      mostrar(`Erro ao compartilhar: ${erro.message}`, 'erro');
    } finally {
      setCompartilhando(false);
    }
  };

  const handleExportar = async () => {
    setExportando(true);
    mostrar('Registrando cópia...', 'info');
    try {
      const resultado = await exportarCertificadoLocal({ matricula, aluno, curso, professor });
      if (resultado.sucesso) {
        // o serviço de exportação já vibrou ao salvar: não repetir
        mostrar(resultado.mensagem, 'sucesso', { haptico: null });
      } else {
        mostrar(resultado.mensagem || 'Falha ao exportar documento.', 'erro');
      }
    } catch (erro) {
      mostrar(`Erro ao exportar: ${erro.message}`, 'erro');
    } finally {
      setExportando(false);
    }
  };

  return (
    <Tela>
      {ehAlunoAtivo && (
        <View style={estilos.tarjaAtiva}>
          <Etiqueta texto="Matrícula do Aluno Selecionado no Painel" tom="sucesso" />
        </View>
      )}

      <View
        style={estilos.certificado}
        accessible
        accessibilityRole="summary"
        accessibilityLabel={`Certificado de conclusão de ${aluno?.nome ?? 'aluno'} no curso ${curso?.titulo ?? ''}, ${curso?.cargaHoraria ?? 0} horas`}
      >
        <Text style={estilos.selo}>Certificado de conclusão</Text>
        <Text style={estilos.nome}>{aluno?.nome ?? 'Aluno'}</Text>
        <Text style={estilos.texto}>concluiu o curso</Text>
        <Text style={estilos.curso}>{curso?.titulo ?? 'Curso'}</Text>
        <View style={estilos.divisor} />
        <Text style={estilos.rodape}>
          {curso?.cargaHoraria ?? 0} horas · Responsável: {professor?.nome ?? 'não definido'}
        </Text>
        <Text style={estilos.rodape}>
          Matrícula em {formatarData(matricula.data)}
        </Text>
        {matricula.certificadoEmitido && (
          <Text style={estilos.rodape}>
            {matricula.dataEmissao
              ? `Emitido em ${formatarData(matricula.dataEmissao)}`
              : 'Data de emissão não registrada'}
          </Text>
        )}
      </View>

      <Cartao estilo={{ marginTop: espaco.lg }}>
        <Text style={tipografia.corpoForte}>
          {matricula.certificadoEmitido
            ? 'Certificado emitido e disponível'
            : matricula.concluida
              ? 'Certificado ainda não emitido'
              : 'Curso ainda em andamento'}
        </Text>
        <Text style={[tipografia.apoio, { marginTop: espaco.xs, marginBottom: espaco.md }]}>
          {matricula.certificadoEmitido
            ? 'Você pode compartilhar o certificado diretamente através de outros aplicativos ou registrar uma cópia dele no app.'
            : matricula.concluida
              ? 'A emissão marca a matrícula como certificada para liberar o compartilhamento.'
              : 'Conclua a matrícula na listagem antes de emitir o certificado.'}
        </Text>

        {!matricula.certificadoEmitido ? (
          matricula.concluida ? (
            <Botao titulo="Emitir certificado" onPress={emitir} dica="Registra a emissão do certificado" />
          ) : null
        ) : (
          <View style={estilos.botoesAcao}>
            <Botao
              titulo={compartilhando ? 'Abrindo compartilhamento...' : 'Compartilhar certificado'}
              onPress={handleCompartilhar}
              desabilitado={compartilhando}
              dica="Abre o menu de compartilhamento do dispositivo para enviar o certificado por WhatsApp, E-mail ou redes"
            />
            <Botao
              titulo={exportando ? 'Registrando cópia...' : 'Registrar cópia no app'}
              variante="secundaria"
              onPress={handleExportar}
              desabilitado={exportando}
              dica="Guarda uma cópia do certificado nos registros internos do app"
            />
          </View>
        )}
      </Cartao>

      <Botao
        titulo="Fechar"
        variante="texto"
        onPress={() => navigation.goBack()}
        estilo={{ marginTop: espaco.md }}
      />
    </Tela>
  );
}

const criarEstilos = ({ cores, tipografia }) => ({
  tarjaAtiva: { marginBottom: espaco.sm, alignItems: 'center' },
  certificado: {
    backgroundColor: cores.papel,
    borderRadius: raio.lg,
    borderWidth: 2,
    borderColor: cores.acento,
    padding: espaco.xl,
    alignItems: 'center',
    gap: espaco.xs,
  },
  selo: { ...tipografia.micro, color: cores.acento, marginBottom: espaco.md },
  nome: { ...tipografia.titulo, textAlign: 'center' },
  texto: { ...tipografia.apoio },
  curso: { ...tipografia.secao, textAlign: 'center', color: cores.primaria },
  divisor: { height: 1, backgroundColor: cores.borda, alignSelf: 'stretch', marginVertical: espaco.lg },
  rodape: { ...tipografia.apoio, textAlign: 'center' },
  botoesAcao: { gap: espaco.sm },
});
