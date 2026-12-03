import React, { useMemo, useState } from 'react';
import { View, Text } from 'react-native';
import Tela, { Grade } from '../components/Tela';
import { Cartao, Etiqueta, TituloSecao, EstadoVazio } from '../components/Cartao';
import { CartaoMetrica } from '../components/Trilha';
import { BotaoAcao } from '../components/LinhaLista';
import CampoSelecao from '../components/CampoSelecao';
import { GraficoArea, GraficoBarras, GraficoColunas, GraficoRosca } from '../components/Graficos';
import { useDados } from '../context/DadosContext';
import { useFeedback } from '../context/FeedbackContext';
import { formatarMoeda, formatarData } from '../utils/formatadores';
import {
  PERIODOS,
  PERIODO_PADRAO,
  montarDashboard,
  classificarPagamento,
  formatarMoedaCompacta,
  formatarPercentual,
} from '../utils/financeiro';
import { espaco } from '../theme';
import { useEstilos, useTema } from '../theme/useTema';

const OPCOES_PERIODO = Object.entries(PERIODOS).map(([valor, p]) => ({ valor, texto: p.curto }));

const TOM_SITUACAO = { pago: 'sucesso', pendente: 'info', atrasado: 'erro', cancelado: 'neutro' };
const NOME_SITUACAO = { pago: 'Pago', pendente: 'Pendente', atrasado: 'Atrasado', cancelado: 'Cancelado' };

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

function textoComparacao({ variacaoReceita, receitaPeriodoAnterior }) {
  if (variacaoReceita == null) return 'Sem receita no período anterior para comparar.';
  const seta = variacaoReceita > 0 ? '↑' : variacaoReceita < 0 ? '↓' : '=';
  return `${seta} ${formatarPercentual(Math.abs(variacaoReceita))} em relação ao período anterior (${formatarMoeda(receitaPeriodoAnterior)}).`;
}

/**
 * Dashboard financeiro + gestão de planos, assinaturas e pagamentos.
 *
 * Toda a matemática vem de utils/financeiro.js (montarDashboard), a partir
 * das coleções do DadosContext; esta tela apenas apresenta. Os indicadores e
 * gráficos reagem ao período escolhido; nada é estimado ou simulado.
 */
export default function FinanceiroScreen() {
  const { cores, tipografia } = useTema();
  const estilos = useEstilos(criarEstilos);
  const dados = useDados();
  const { mostrar } = useFeedback();
  const [periodo, setPeriodo] = useState(PERIODO_PADRAO);

  const painel = useMemo(
    () => montarDashboard(
      { pagamentos: dados.pagamentos, assinaturas: dados.assinaturas, planos: dados.planos },
      periodo
    ),
    [dados.pagamentos, dados.assinaturas, dados.planos, periodo]
  );
  const { indicadores: ind, intervalo } = painel;
  const unidade = intervalo.granularidade === 'dia' ? 'dia' : 'mês';

  const corSituacao = {
    pago: cores.sucesso,
    pendente: cores.primaria,
    atrasado: cores.erro,
    cancelado: cores.bordaForte,
  };
  const temReceita = painel.serieReceita.some((g) => g.valor > 0);
  const temReceitaPorPlano = painel.receitaPorPlano.some((p) => p.valor > 0);
  const temNovasAssinaturas = ind.novasAssinaturasPeriodo > 0;
  const valorDistribuido = painel.distribuicao.reduce((t, d) => t + d.valor, 0);

  return (
    <Tela>
      <CampoSelecao
        rotulo="Período de análise"
        opcoes={OPCOES_PERIODO}
        valorSelecionado={periodo}
        onSelecionar={setPeriodo}
      />
      <Text style={estilos.periodo} accessibilityLiveRegion="polite">
        {intervalo.rotulo}: {intervalo.descricao}
      </Text>

      <TituloSecao texto="Receita recebida" apoio="Somente pagamentos aprovados (status Pago)." />
      <Grade>
        <CartaoMetrica
          rotulo="Receita no período"
          valor={formatarMoeda(ind.receitaPeriodo)}
          apoio={textoComparacao(ind)}
        />
        <CartaoMetrica
          rotulo="Receita do mês atual"
          valor={formatarMoeda(ind.receitaMesAtual)}
          apoio={`${ind.mesAtual[0].toUpperCase()}${ind.mesAtual.slice(1)}, até hoje.`}
        />
        <CartaoMetrica
          rotulo="Receita total"
          valor={formatarMoeda(ind.receitaTotal)}
          apoio="Todos os pagamentos aprovados já registrados."
        />
      </Grade>

      <TituloSecao texto="Cobranças no período" apoio="Pagamentos com data de referência dentro do período." />
      <Grade colunasCompactas={2}>
        <CartaoMetrica rotulo="Aprovados" valor={ind.aprovados.quantidade} apoio={formatarMoeda(ind.aprovados.valor)} />
        <CartaoMetrica rotulo="Pendentes" valor={ind.pendentes.quantidade} apoio={`${formatarMoeda(ind.pendentes.valor)} a vencer`} />
        <CartaoMetrica rotulo="Atrasados" valor={ind.atrasados.quantidade} apoio={`${formatarMoeda(ind.atrasados.valor)} vencidos`} />
        <CartaoMetrica
          rotulo="Inadimplência"
          valor={formatarPercentual(ind.taxaInadimplencia)}
          apoio={ind.taxaInadimplencia == null ? 'Sem cobranças vencidas no período.' : 'Atrasado ÷ (pago + atrasado).'}
        />
        <CartaoMetrica
          rotulo="Assinaturas ativas"
          valor={ind.assinaturasAtivas}
          apoio={`${plural(ind.novasAssinaturasPeriodo, 'nova', 'novas')} no período.`}
        />
      </Grade>

      <TituloSecao
        texto="Evolução da receita"
        apoio={`Valor recebido por ${unidade}. Toque no gráfico para ver cada ${unidade}.`}
      />
      {temReceita ? (
        <Cartao>
          <GraficoArea
            grupos={painel.serieReceita}
            formatarValor={formatarMoeda}
            formatarEixo={formatarMoedaCompacta}
            rotuloAcessivel={`Gráfico de receita por ${unidade}. Total no período: ${formatarMoeda(ind.receitaPeriodo)}.`}
            instrucao={`Total no período: ${formatarMoeda(ind.receitaPeriodo)}.`}
          />
        </Cartao>
      ) : (
        <EstadoVazio
          titulo="Nenhum pagamento aprovado no período"
          descricao="Não há receita recebida entre essas datas. Escolha um período maior para ver a evolução."
        />
      )}

      <TituloSecao texto="Situação dos pagamentos" apoio="Participação de cada situação no valor do período." />
      {painel.totalPagamentosPeriodo > 0 && valorDistribuido > 0 ? (
        <Cartao>
          <GraficoRosca
            fatias={painel.distribuicao.map((d) => ({
              chave: d.situacao,
              rotulo: d.rotulo,
              valor: d.valor,
              quantidade: d.quantidade,
              cor: corSituacao[d.situacao],
            }))}
            formatarValor={formatarMoeda}
            rotuloCentral={{
              valor: String(painel.totalPagamentosPeriodo),
              texto: painel.totalPagamentosPeriodo === 1 ? 'pagamento' : 'pagamentos',
            }}
            detalharFatia={(f, total) =>
              `${plural(f.quantidade, 'pagamento', 'pagamentos')} · ${formatarPercentual(total > 0 ? f.valor / total : 0, 0)}`}
            rotuloAcessivel="Gráfico de rosca da situação dos pagamentos no período"
          />
        </Cartao>
      ) : (
        <EstadoVazio
          titulo="Nenhum pagamento no período"
          descricao="Não há lançamentos com vencimento ou pagamento entre essas datas."
        />
      )}

      <TituloSecao texto="Receita por plano" apoio="Recebido em cada plano no período, do maior para o menor. Toque para detalhar." />
      {temReceitaPorPlano ? (
        <Cartao>
          <GraficoBarras
            itens={painel.receitaPorPlano.map((p) => ({ ...p, chave: p.planoId, rotulo: p.nome }))}
            formatarValor={formatarMoeda}
            detalharItem={(p) =>
              `${plural(p.quantidade, 'pagamento aprovado', 'pagamentos aprovados')} · ${formatarPercentual(p.participacao, 0)} da receita do período.`}
            rotuloAcessivel="Gráfico de barras da receita por plano"
          />
        </Cartao>
      ) : (
        <EstadoVazio titulo="Sem receita por plano no período" descricao="Nenhum plano recebeu pagamentos aprovados entre essas datas." />
      )}

      <TituloSecao
        texto="Novas assinaturas"
        apoio="Pela data de início. O cadastro não guarda a data de cancelamento, por isso não é possível mostrar quantas estavam ativas em cada mês."
      />
      {temNovasAssinaturas ? (
        <Cartao>
          <GraficoColunas
            grupos={painel.novasAssinaturas}
            formatarValor={(v) => plural(v, 'nova assinatura', 'novas assinaturas')}
            rotuloAcessivel={`Gráfico de novas assinaturas por ${unidade}`}
            instrucao={`${plural(ind.novasAssinaturasPeriodo, 'nova assinatura', 'novas assinaturas')} no período.`}
          />
        </Cartao>
      ) : (
        <EstadoVazio titulo="Nenhuma assinatura iniciada no período" descricao="As assinaturas aparecem aqui pela data de início." />
      )}

      <TituloSecao texto="Planos" apoio={`${ind.assinaturasAtivas} assinaturas ativas no momento.`} />
      {dados.planos.map((plano) => {
        const assinantes = dados.assinaturas.filter((a) => a.planoId === plano.id && a.ativa).length;
        return (
          <Cartao key={plano.id} estilo={estilos.item}>
            <View style={estilos.linha}>
              <View style={{ flex: 1 }}>
                <Text style={tipografia.corpoForte}>{plano.nome}</Text>
                <Text style={tipografia.apoio}>{plano.periodicidade}</Text>
              </View>
              <Text style={tipografia.corpoForte}>{formatarMoeda(plano.valor)}</Text>
            </View>
            <Etiqueta
              texto={`${assinantes} ${assinantes === 1 ? 'assinante ativo' : 'assinantes ativos'}`}
              tom={assinantes > 0 ? 'info' : 'neutro'}
            />
          </Cartao>
        );
      })}

      <TituloSecao texto="Assinaturas" />
      {dados.assinaturas.map((assinatura) => {
        const aluno = dados.usuarioPorId(assinatura.alunoId);
        const plano = dados.planos.find((p) => p.id === assinatura.planoId);
        return (
          <Cartao
            key={assinatura.id}
            estilo={estilos.item}
            faixa={assinatura.ativa ? cores.sucesso : cores.borda}
          >
            <Text style={tipografia.corpoForte}>{aluno?.nome ?? 'Pessoa removida'}</Text>
            <Text style={tipografia.apoio}>
              Plano {plano?.nome ?? '—'} · desde {formatarData(assinatura.inicio)}
            </Text>
            <Etiqueta
              texto={assinatura.ativa ? 'Ativa' : 'Cancelada'}
              tom={assinatura.ativa ? 'sucesso' : 'neutro'}
            />
            <BotaoAcao
              texto={assinatura.ativa ? 'Cancelar' : 'Reativar'}
              destrutivo={assinatura.ativa}
              rotulo={`${assinatura.ativa ? 'Cancelar' : 'Reativar'} assinatura de ${aluno?.nome ?? 'pessoa'}`}
              dica={assinatura.ativa ? 'Encerra a assinatura' : 'Volta a cobrar o plano'}
              onPress={() => {
                dados.alternarAssinatura(assinatura.id);
                if (assinatura.ativa) {
                  mostrar('Assinatura cancelada.', 'info', { haptico: 'warning' });
                } else {
                  mostrar('Assinatura reativada.', 'sucesso');
                }
              }}
            />
          </Cartao>
        );
      })}

      <TituloSecao texto="Pagamentos" />
      {dados.pagamentos.length === 0 ? (
        <EstadoVazio titulo="Sem pagamentos" descricao="Os lançamentos das assinaturas aparecem aqui." />
      ) : (
        dados.pagamentos.map((pagamento) => {
          const situacao = classificarPagamento(pagamento);
          const pago = situacao === 'pago';
          const podeRegistrar = situacao === 'pendente' || situacao === 'atrasado';
          return (
            <Cartao key={pagamento.id} estilo={estilos.item} faixa={corSituacao[situacao]}>
              <View style={estilos.linha}>
                <View style={{ flex: 1 }}>
                  <Text style={tipografia.corpoForte}>{formatarMoeda(pagamento.valor)}</Text>
                  <Text style={tipografia.apoio}>
                    Vencimento {formatarData(pagamento.data)}
                    {pago && pagamento.dataPagamento ? ` · pago em ${formatarData(pagamento.dataPagamento)}` : ''}
                  </Text>
                </View>
                <Etiqueta texto={NOME_SITUACAO[situacao]} tom={TOM_SITUACAO[situacao]} />
              </View>
              {podeRegistrar && (
                <BotaoAcao
                  texto="Registrar pagamento"
                  rotulo={`Registrar pagamento de ${formatarMoeda(pagamento.valor)}`}
                  dica="Marca o lançamento como pago na data de hoje"
                  onPress={() => {
                    dados.registrarPagamento(pagamento.id);
                    mostrar('Pagamento registrado.');
                  }}
                />
              )}
            </Cartao>
          );
        })
      )}
    </Tela>
  );
}

const criarEstilos = ({ tipografia }) => ({
  periodo: { ...tipografia.apoio, marginTop: -espaco.sm },
  item: { marginBottom: espaco.md, gap: espaco.sm },
  linha: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco.md },
});
