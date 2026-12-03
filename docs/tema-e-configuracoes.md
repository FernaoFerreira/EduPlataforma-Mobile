# Tema escuro e tela de Configurações

Esta melhoria corrige o tema escuro, que até aqui só funcionava em parte, e reúne as preferências globais em uma tela própria de **Configurações**. Antes, essas preferências ficavam misturadas aos indicadores do Painel.

---

## 1. Problema encontrado no tema escuro

O tema era guardado corretamente no `PreferenciasContext`, mas quase nenhum componente o lia:

- **Tipografia presa no tema claro.** Em `src/theme/index.js`, o objeto `tipografia` era criado uma única vez, quando o módulo carregava, a partir das cores do tema claro (`color: cores.tinta`, sendo `cores = coresClaro`). Todo texto que usava `tipografia.corpo`, `tipografia.titulo` e os demais níveis continuava azul-marinho escuro sobre o fundo escuro.
- **Estilos estáticos.** Os componentes e as telas montavam `StyleSheet.create({...})` no carregamento do módulo com o `cores` claro: botões, campos, chips, trilha, cabeçalhos, barra de abas, aviso flutuante e tela de carregamento. Esses estilos nunca eram recriados quando o tema mudava.
- **Correção parcial e manual.** Apenas `Tela`, `Cartao`, `EstadoVazio` e `CertificadoScreen` sobrepunham algumas cores com `coresTema`, uma por uma. Os textos internos desses mesmos componentes (títulos de seção, linhas de lista, rótulos de campos) não eram cobertos.
- **Combinações de cor da paleta escura com contraste insuficiente.** Erro sobre `erroClaro` tinha 3,6:1, a etiqueta informativa tinha 2,8:1 e as bordas dos campos tinham 1,9:1. Além disso, o texto sobre superfícies preenchidas usava `papel`, um token de fundo, no lugar de um token de texto.

## 2. Correções realizadas

### 2.1 Tema como dado dinâmico

| Arquivo | Mudança |
|---|---|
| `src/theme/index.js` | `criarTipografia(cores)` e `criarSombra(cores)` geram tipografia e sombra para cada tema, e `obterTema(nome)` devolve o tema completo. Os objetos são criados uma vez por tema, então mantêm a mesma referência entre renderizações. |
| `src/theme/useTema.js` (novo) | `useTema()` devolve o tema ativo. `useEstilos(criarEstilos)` devolve a folha de estilos do componente para o tema ativo; ela é criada uma vez por tema e guardada em cache. |

Padrão adotado em **todos** os componentes e telas que usam cor:

```js
const criarEstilos = ({ cores, tipografia }) => ({
  titulo: { ...tipografia.secao },
  caixa: { backgroundColor: cores.papel, borderColor: cores.borda },
});

function MeuComponente() {
  const estilos = useEstilos(criarEstilos);  // estilos do tema ativo
  const { cores } = useTema();               // para cores usadas inline (ex.: faixa)
  ...
}
```

A família tipográfica, os tamanhos, os pesos, o espaçamento entre letras e o respeito ao tamanho de fonte do sistema (`allowFontScaling`) continuam iguais. Só a **cor** passou a vir do tema, e um teste automatizado garante isso.

Os exports `cores`, `tipografia` e `sombra` continuam existindo, ainda com os valores do tema claro, para manter compatibilidade. Nenhum componente os usa mais para estilizar a interface.

### 2.2 Paleta e contraste

- Novos tokens: `sobrePrimaria` (texto sobre botão primário, chip ativo e aviso flutuante), `realceTexto` (texto da etiqueta informativa), `erroPressionado` (substitui o `#F3D3D1` que estava fixo no código do `Botao`) e `sombra`.
- Tons escuros ajustados: `primariaClara` `#172554`, `erroClaro` `#450A0A` e `bordaForte` `#71819A`.
- Todas as combinações de texto passam no nível AA da WCAG (4,5:1) **nos dois temas**. As bordas de campos têm pelo menos 3:1. Um teste calcula essas razões.

### 2.3 O que passou a acompanhar o tema

- **Componentes:** `Botao` (todas as variantes), `BotaoFlutuante`, `CampoTexto` (rótulo, texto digitado, placeholder, ajuda, erro, cor do cursor e teclado escuro no iOS), `CampoSelecao`, `Cartao`, `Etiqueta`, `TituloSecao`, `EstadoVazio`, `LinhaLista`, `BotaoAcao`, `Trilha` e `CartaoMetrica`.
- **Navegação:** cabeçalhos das pilhas, barra de abas, ícones das abas e o tema do React Navigation (`DarkTheme` como base no modo escuro).
- **Contextos:** aviso flutuante (`FeedbackContext`) e tela de carregamento (`DadosContext`).
- **Telas:** as 13 telas existentes, sem cores fixas restantes.
- **Elementos nativos:** `Appearance.setColorScheme` faz alertas e seletores do sistema seguirem o tema escolhido no app. `app.json` passou a usar `"userInterfaceStyle": "automatic"`; com `"light"`, o sistema sempre informaria tema claro e o modo automático não funcionaria.

## 3. Tela de Configurações

**Acesso:** engrenagem ⚙ no cabeçalho da tela inicial de cada aba (Painel, Cursos, Matrículas, Pessoas e Financeiro). A tela abre acima das abas, e o botão de voltar retorna ao ponto de onde o usuário saiu. Não foi criada uma sexta aba: os rótulos não caberiam sem truncar em telefones de 360 dp.

| Seção | Conteúdo | Origem |
|---|---|---|
| **Aparência** | Tema: Claro, Escuro ou **Automático** (segue o sistema). Mostra qual tema está em uso. | `PreferenciasContext` (`modoTema`, `tema`, `definirTema`) |
| **Preferências da aplicação** | Bibliografia nos cursos (liga/desliga) e aluno ativo na sessão. Botão para restaurar as preferências padrão, com confirmação. | `PreferenciasContext` |
| **Informações da aplicação** | Nome e versão (de `app.json`), sistema operacional e versão, versão do React Native e origem dos dados (servidor ou dispositivo). | `app.json`, `Platform`, `DadosContext` |

Não foram criadas configurações fictícias. A preferência `notificacoesHabilitadas`, que existe no armazenamento, **não** aparece na tela porque nenhuma parte do app a utiliza.

O **Painel** perdeu a seção "Preferências globais" e mantém só indicadores, atalhos, o estado da conexão e o diagnóstico dos recursos nativos. O atalho "Ativar busca de referências" no detalhe do curso continua funcionando, porque usa o mesmo estado global.

## 4. Gerenciamento de estado

Não foi criado um `ConfiguracoesContext`. O `PreferenciasContext` já era o lugar central das preferências, persistidas no `AsyncStorage`, e um segundo contexto criaria duas fontes de verdade para os mesmos dados. A reorganização ocorreu dentro dele:

- **`modoTema`** guarda a escolha do usuário (`'claro'`, `'escuro'` ou `'sistema'`) e é o valor persistido, na mesma chave `tema` de antes.
- **`tema`** é o tema efetivamente aplicado, sempre `'claro'` ou `'escuro'`. Ele é calculado por `resolverTema(modoTema, useColorScheme())`. Quem já lia `tema` (`App.js`, `StatusBar`) continua funcionando sem mudanças.
- `definirTema` passou a aceitar `'sistema'`. `alternarTema` parte do tema em uso.

Fluxo: Configurações chama `definirTema('escuro')`, o contexto atualiza e salva no `AsyncStorage`, e `useTema`/`useEstilos` em toda a árvore renderizam de novo com o tema escuro. Na próxima abertura do app, `carregarPreferencias()` restaura a escolha. Nenhuma dependência nova foi adicionada.

## 5. Arquivos

**Criados:** `src/theme/useTema.js`, `src/screens/ConfiguracoesScreen.js`, `src/components/Interruptor.js` (extraído do formulário de curso e agora reutilizado), `src/components/BotaoCabecalho.js` (ações de cabeçalho e botão de configurações) e `src/__tests__/tema.test.js`.

**Modificados:** `app.json`, `src/theme/index.js`, `src/context/PreferenciasContext.js`, `FeedbackContext.js`, `DadosContext.js`, `src/navigation/index.js`, todos os componentes de `src/components/`, as telas que usam cor e `src/__tests__/telas.test.js`.

## 6. Testes e validação

- `npm test`: **9 suítes / 69 testes passando**, 11 deles novos em `tema.test.js`:
  - contraste AA de todas as combinações de texto nos dois temas;
  - mesmos tokens nos dois temas;
  - tipografia que muda só de cor;
  - `resolverTema`;
  - `useEstilos` recriando estilos ao trocar o tema;
  - seções, alterações e persistência na tela de Configurações;
  - restauração dos padrões;
  - **teste de integração com o `App` completo**: abre Configurações pelo cabeçalho, escolhe o tema escuro, confere a cor dos textos em outras telas (Painel e Cursos, incluindo rótulos de formulário e itens de lista), reinicia o app e confirma que o tema continua aplicado e que Configurações mostra a escolha.
- Cobertura global: 88,8% de statements, 76,1% de branches, 86,6% de functions e 88,2% de lines.
- `npm run test:node`: 55/55. `npm run lint`: sem erros nem avisos. `npx expo-doctor`: 20/20.
- `npx expo export --platform android`: o bundle é gerado sem erros.

## 7. Limitações

- A conferência visual foi feita por testes automatizados (cores efetivas dos elementos) e pelo cálculo de contraste, **não em aparelho ou emulador**. Vale percorrer as telas nos dois temas antes de entregar.
- A mudança em `userInterfaceStyle` (`app.json`) só vale em builds nativos novos (EAS ou `expo run`). No Expo Go o comportamento depende da versão do app cliente.
