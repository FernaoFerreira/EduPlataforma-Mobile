# Dashboard financeiro e feedback tátil

Esta melhoria transforma a aba **Financeiro** em um dashboard administrativo, com indicadores, gráficos interativos e filtros de período, e adiciona **feedback tátil (háptico)** às interações do app inteiro, com uma opção global para ligar e desligar.

---

## 1. Dados financeiros disponíveis

A auditoria do modelo (`src/data/seed.js`, `db.json` e `DadosContext`) definiu o que pode ser mostrado sem inventar informação:

| Coleção | Campos | Observação |
|---|---|---|
| `pagamentos` | `id`, `assinaturaId`, `valor`, `data`, `status`, `dataPagamento` (nova) | `data` é o **vencimento**. Os dados de exemplo só têm os status `Pago` e `Pendente`. |
| `assinaturas` | `id`, `planoId`, `alunoId`, `ativa`, `inicio` | Não há data de cancelamento. |
| `planos` | `id`, `nome`, `valor`, `periodicidade` | `valor` é o preço contratado, **não** receita. |

Um pagamento chega ao seu plano pela assinatura: `pagamento.assinaturaId → assinatura.planoId`.

**Mudança no modelo:** antes, registrar um pagamento só trocava o status para `Pago`, sem guardar quando isso aconteceu. Agora `registrarPagamento` também grava `dataPagamento` (a data de hoje), no armazenamento local e no backend. Sem essa data, a receita recebida hoje de uma cobrança vencida em outubro apareceria em outubro.

## 2. Estrutura do módulo

```text
src/utils/financeiro.js       Cálculos (funções puras, sem React)
src/components/Graficos.js    Gráficos: GraficoArea, GraficoRosca, GraficoBarras, GraficoColunas
src/screens/FinanceiroScreen.js  Apresentação: filtro, indicadores, gráficos e gestão
```

A tela chama `montarDashboard({ pagamentos, assinaturas, planos }, periodo)` dentro de um `useMemo` e apenas exibe o resultado. Os dados vêm das coleções que já existiam no `DadosContext`: nenhum estado novo nem cópia de dados foi criado. Registrar um pagamento ou cancelar uma assinatura atualiza o dashboard na mesma hora.

## 3. Regras de cálculo

**Situação de cada pagamento** (`classificarPagamento`):

| Situação | Regra |
|---|---|
| Aprovado | status `Pago` |
| Cancelado | status `Cancelado` (tratado, embora não exista nos dados de exemplo) |
| Atrasado | status `Atrasado`, ou não pago com vencimento **antes de hoje** |
| Pendente | não pago com vencimento hoje ou no futuro (a vencer) |

**Data de referência** (usada pelos filtros de período):
- **Aprovado:** `dataPagamento`. Registros antigos não têm esse campo; para eles usa-se o vencimento.
- **Demais situações:** o vencimento.

**Indicadores:**

| Indicador | O que representa |
|---|---|
| Receita no período | Soma dos pagamentos **aprovados** com data de referência no período. |
| Comparação | Variação em relação à janela anterior de mesmo tamanho. Se a janela anterior não teve receita, o app mostra "Sem receita no período anterior para comparar" em vez de um percentual sem sentido. |
| Receita do mês atual | Aprovados do dia 1º do mês até hoje. |
| Receita total | Todos os aprovados, sem filtro de período. |
| Aprovados, Pendentes, Atrasados | Quantidade e valor no período. |
| Inadimplência | `valor atrasado ÷ (valor aprovado + valor atrasado)` no período. Pendentes a vencer e cancelados ficam fora, porque ainda não eram cobráveis ou deixaram de ser. Sem nenhuma cobrança vencida, mostra "—", e não 0%. |
| Assinaturas ativas | Situação atual (`ativa: true`). O apoio do cartão mostra quantas começaram no período. |

**Garantias:**
- Pendentes, atrasados e cancelados **nunca** entram em receita.
- O preço do plano nunca é tratado como receita.
- Pagamentos com o mesmo `id` contam uma única vez.
- Valores inválidos ou negativos são descartados.

**Períodos:**
- **7 e 30 dias:** agrupam por dia e terminam hoje.
- **6 e 12 meses:** agrupam por mês, do dia 1º do primeiro mês até hoje.

O mês atual entra **parcial** (até hoje) tanto na série quanto na comparação.

## 4. Gráficos

| Gráfico | Tipo | Conteúdo |
|---|---|---|
| Evolução da receita | Linha com área | Receita recebida por dia ou mês. Tocar num ponto mostra a data e o valor. |
| Situação dos pagamentos | Rosca + legenda | Valor de cada situação no período. A legenda sempre lista as quatro situações, com quantidade, percentual e valor; tocar realça a fatia. |
| Receita por plano | Barras horizontais | Planos do maior para o menor. Tocar mostra a quantidade de pagamentos e a participação na receita. |
| Novas assinaturas | Colunas | Assinaturas iniciadas por dia ou mês. |

**Biblioteca:** os gráficos são componentes próprios. A linha/área e a rosca usam `react-native-svg` (instalado com `npx expo install`, compatível com o SDK 58 e com o Expo Go). As barras e as colunas são feitas só com `View`. Não foi adicionada uma biblioteca de gráficos, porque elas trazem dependências nativas extras e estilos próprios difíceis de alinhar aos temas.

**Legibilidade:**
- A largura do gráfico é medida pelo próprio contêiner (`onLayout`), então não há rolagem horizontal.
- Os rótulos do eixo X são espaçados automaticamente (em 340 px aparecem a cada 3 meses, ancorados no mês atual).
- Nomes de plano ficam acima da barra, então nunca são cortados.
- Valores aparecem em R$ e datas em dd/mm/aaaa ou "dezembro de 2026".
- Todas as cores vêm do tema ativo, nos modos claro e escuro.

**Estados vazios:** quando não há dados no período, cada gráfico é substituído por uma mensagem explicando o motivo. Nenhum valor é simulado.

**Acessibilidade:** cada ponto, coluna, barra e item de legenda é um botão com o valor no rótulo. O quadro de detalhe é anunciado pelo leitor de tela.

## 5. Feedback tátil (háptico)

### Serviço central — `src/services/haptics.js`

| Método | API do expo-haptics | Uso |
|---|---|---|
| `selection()` | `selectionAsync()` | troca de aba, filtros, opções, interruptores, pontos e barras dos gráficos |
| `light()` | `impactAsync(Light)` | ações simples: abrir formulário (botão +), Editar, expandir módulo, botões do cabeçalho, desfazer conclusão |
| `medium()` | `impactAsync(Medium)` | exclusões confirmadas, restauração de dados ou preferências |
| `heavy()` | `impactAsync(Heavy)` | disponível, sem uso: nenhuma ação do app pede impacto forte |
| `success()` | `notificationAsync(Success)` | cadastro, edição, matrícula, conclusão de curso, emissão de certificado, registro de pagamento, reativação de assinatura |
| `warning()` | `notificationAsync(Warning)` | abertura de confirmação destrutiva, cancelamento de assinatura |
| `error()` | `notificationAsync(Error)` | formulário inválido, exclusão bloqueada por vínculo, falhas de rede e de compartilhamento |

O serviço:
- respeita a preferência global;
- ignora plataformas sem motor háptico (web);
- absorve qualquer exceção ou promessa rejeitada da biblioteca, para que o háptico nunca interrompa a operação;
- descarta um segundo disparo que chegue até **60 ms** depois do anterior, evitando vibração duplicada.

### Como chega às telas, sem chamadas espalhadas

1. **`FeedbackContext.mostrar(mensagem, tipo, { haptico })`:** cada aviso já dispara o háptico do seu tipo (`sucesso`→success, `erro`→error, `aviso`→warning). Mensagens `info` ("Preparando…") não vibram. A opção `haptico` sobrescreve o padrão, por exemplo `'medium'` nas exclusões ou `null` quando outra parte já vibrou. Assim, todas as operações de CRUD, as acadêmicas e as financeiras que já confirmavam com um aviso ganharam o háptico certo.
2. **Componentes compartilhados:** `CampoSelecao`, `Interruptor`, `BotaoFlutuante`, `BotaoCabecalho`, `LinhaLista` (Editar e abertura da confirmação de exclusão) e os gráficos.
3. **Navegação:** `tabPress` da barra de abas.

**Vibração da Etapa 7:** `vibrarDispositivo`, da Vibration API, continua existindo e agora também respeita a preferência. A vibração que o Painel fazia ao sincronizar foi retirada, porque a mensagem de sucesso já vibra; manter as duas daria vibração dupla.

**Fora do escopo:** o app não tem "conclusão de aulas" (aulas não têm estado de conclusão), por isso não há háptico para isso.

### Configuração global e persistência

- **Onde:** Configurações → *Preferências da aplicação* → **Feedback tátil**, com interruptor e descrição.
- **Estado:** `PreferenciasContext` expõe `hapticsHabilitado` e `definirHaptics`, e repassa o valor ao serviço com `configurarHaptics`. O serviço também é chamado fora da árvore React, por isso recebe a preferência por configuração e não por hook.
- **Persistência:** a preferência é salva no `AsyncStorage`, junto com as demais (`@eduplataforma:preferencias`, campo `hapticsHabilitado`, padrão `true`), e volta ao reabrir o app.
- **Ao religar,** o app confirma com uma vibração de sucesso.
- **Desligado,** nenhuma interação vibra, inclusive a demonstração de vibração da Etapa 7 no Painel.

## 6. Testes

```bash
cd my-app
npm test                 # Jest + React Native Testing Library
npm run test:coverage    # com cobertura
npm run test:node        # suíte complementar Node (serviços)
npm run lint
```

### `src/__tests__/financeiro.test.js` (17 testes, data fixa em 02/12/2026)

- receita só com aprovados;
- pendentes e cancelados fora;
- atrasado × pendente;
- deduplicação;
- valores inválidos;
- data de referência;
- agrupamento por dia e por mês;
- período anterior;
- distribuição por situação;
- receita por plano (ordem, participação, "Plano não identificado");
- novas assinaturas;
- reação ao filtro;
- comparação;
- dados vazios;
- os dados de exemplo do app conferidos à mão: R$ 528,90 recebidos e 8,6% de inadimplência.

### `src/__tests__/haptics.test.js` (11 testes)

- Cada método chama a API correta.
- Sem vibração quando desligado.
- Falhas da biblioteca são absorvidas.
- A janela anti-duplicidade funciona.
- `vibrarDispositivo` respeita a preferência.
- `mostrar()` vibra conforme o tipo.
- Seleção vibra.
- O interruptor das Configurações desliga o háptico, persiste e volta desligado ao reabrir.
- A tela financeira inteira com a data congelada:
  - indicadores;
  - legenda e barras interativas;
  - gráfico de linha e de colunas com largura medida, plotando os meses reais;
  - filtro de 7 dias com estados vazios;
  - registro de pagamento virando receita do mês.

### Resultados desta entrega

| Verificação | Resultado |
|---|---|
| Jest | 11 suítes, 97 testes passando |
| Cobertura | 90,5% statements, 77,9% branches |
| Testes Node | 55/55 |
| ESLint | sem erros |
| `expo-doctor` | 20/20 |
| `expo install --check` | dependências alinhadas |
| Bundle | Android e iOS gerados |
| Servidor de desenvolvimento | `expo start` subiu e serviu o bundle |

## 7. Limitações

- **Poucos dados:** os dados de exemplo têm só três pagamentos (janeiro, setembro e outubro de 2026). Nos filtros de 7 e 30 dias os gráficos mostram estado vazio. Para ver mais pontos, cadastre lançamentos no `db.json` ou registre pagamentos no app.
- **Assinaturas:** sem data de cancelamento não é possível reconstruir quantas assinaturas estavam ativas em cada mês; o gráfico mostra só as novas. Isso também é explicado na própria tela.
- **Cancelados:** a categoria só aparece com valores se existirem pagamentos com status `Cancelado`, que hoje nenhuma tela cria.
- **Receita antiga:** pagamentos registrados antes desta versão não têm `dataPagamento`, então a receita deles fica no mês do vencimento.
- **`calcularReceitas`:** a função antiga (`regrasNegocio.js`), usada pelo Painel, continua contando qualquer status diferente de `Pago` como "pendente". A regra não foi alterada.
- **Testes em aparelho:** a intensidade e a sensação do háptico, assim como a aparência dos gráficos em telas reais, não foram verificadas em aparelho, só por testes automatizados.
