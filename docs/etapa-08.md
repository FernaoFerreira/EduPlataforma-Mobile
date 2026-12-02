# Etapa 8 — Segurança, Testes e Qualidade de Código

Versão da entrega: tag Git `etapa-08`.

---

## 1. Objetivo da etapa

Consolidar a qualidade técnica do **EduPlataforma Mobile** por meio de quatro frentes complementares, preservando integralmente as funcionalidades, a identidade visual e a experiência de navegação construídas nas etapas anteriores:

1. **Segurança proporcional à arquitetura real:** auditoria de informações sensíveis, endurecimento de regras de `.gitignore`, sanitização e validação rigorosa de entradas, proteção contra estados inconsistentes nas operações CRUD e documentação transparente sobre rede e credenciais.
2. **Testes automatizados abrangentes:** configuração de Jest + `jest-expo` + React Native Testing Library cobrindo regras de negócio, validadores, formatadores, contextos, componentes reutilizáveis, telas e navegação integrada, superando a meta mínima de 70% de cobertura nas quatro métricas (Statements, Branches, Functions e Lines).
3. **Organização e separação de responsabilidades:** extração de regras de negócio, validações e formatadores para módulos puros e reutilizáveis em `src/utils/`, reduzindo duplicação e acoplamento nas telas.
4. **Análise estática de código:** configuração funcional do ESLint 9 com `eslint-config-expo` e correção de todos os problemas detectados no código-fonte.

---

## 2. Informações sensíveis existentes na aplicação e como são protegidas

A auditoria completa do repositório (`App.js`, `app.json`, `babel.config.js`, `package.json` e todos os módulos de `src/`) confirmou que:

- **Não existem credenciais, chaves de API, senhas, tokens ou segredos hardcoded** no código-fonte nem no histórico recente inspecionado.
- **Dados iniciais (`my-app/src/data/seed.js`):** contêm apenas registros acadêmicos fictícios carregados em memória para demonstração (nomes fictícios e e-mails sob o domínio reservado RFC 2606 `@exemplo.com`, sem senhas, CPFs, telefones ou dados pessoais reais).
- **Variáveis de ambiente (`.env` / `.env.example`):** como a aplicação opera 100% em memória e não possui configurações dependentes de ambiente (como URLs de API ou chaves públicas), **não foi criado um arquivo `.env.example` artificial**, mantendo aderência estrita à arquitetura real do projeto.
- **Proteção no controle de versão (`.gitignore`):** o arquivo `.gitignore` da raiz foi aprimorado para:
  - bloquear `.env` e todas as variações `.env.*` (preservando `!.env.example` caso variáveis sejam necessárias em etapas futuras);
  - bloquear chaves privadas, certificados de assinatura mobile e arquivos de configuração de serviços (`*.keystore`, `*.jks`, `*.p8`, `*.p12`, `*.key`, `*.mobileprovision`, `google-services.json`, `GoogleService-Info.plist`);
  - corrigir a entrada `android/local.properties` (anteriormente escrita com barra final `android/local.properties/`);
  - ignorar os diretórios de relatórios gerados automaticamente pelos testes (`coverage/` e `my-app/coverage/`).

---

## 3. Estratégia de comunicação segura

Foram inspecionadas todas as dependências e todos os arquivos de código em busca de chamadas de rede (`fetch`, `axios`, `XMLHttpRequest`, `WebSocket` ou links externos dinâmicos):

- **Condição atual:** **não existe integração com backend nem comunicação com serviços externos** nesta etapa do projeto. Todas as leituras e gravações ocorrem localmente em memória por meio de `DadosContext`.
- Não há conexões HTTP inseguras configuradas nem permissões de tráfego em texto claro (`usesCleartextTraffic` / `NSAllowsArbitraryLoads`) em `app.json`.
- Nenhuma API fictícia foi introduzida apenas para simular tráfego de rede. Quando a camada de acesso em `DadosContext` for conectada a um backend real em etapas futuras, todas as URLs de produção deverão utilizar obrigatoriamente `HTTPS` e ser injetadas por variáveis de ambiente (`EXPO_PUBLIC_*`).

---

## 4. Estratégia de armazenamento e utilização de tokens ou credenciais

- **Condição atual:** **não existe autenticação implementada nem gerenciamento de sessão ou tokens** na aplicação atual. O painel administrativo assume um operador autenticado localmente para fins acadêmicos, e o campo `perfil` (`Administrador`, `Professor`, `Aluno`) nos cadastros de pessoas representa apenas um atributo de domínio.
- Não há credenciais ou tokens armazenados em `AsyncStorage`, em variáveis globais ou no código-fonte.
- Não foi adicionada autenticação artificial nem dependência ociosa. Em eventual evolução com login e sessão, o armazenamento de tokens no dispositivo deverá utilizar `expo-secure-store` (Keychain no iOS / Keystore criptografado no Android), nunca `AsyncStorage`.

---

## 5. Descrição dos testes automatizados desenvolvidos

A suíte de testes foi implementada em `my-app/src/__tests__/` utilizando **Jest 29**, **`jest-expo`** e **React Native Testing Library v14**, validando comportamentos reais, interações do usuário, fluxos de erro e estados de borda:

1. **Testes unitários de formatação (`formatadores.test.js`):**
   - Formatação monetária em BRL (`formatarMoeda`) para inteiros, decimais, strings numéricas, zero e tratamento seguro de `null`, `undefined`, `NaN` e `Infinity`.
   - Formatação de datas (`formatarData`) garantindo ausência de deslocamento indevido de fuso horário em strings ISO `YYYY-MM-DD`, suporte a timestamps ISO completos e rejeição segura de datas inválidas no calendário (como `2026-02-31` ou `2026-13-01`).
2. **Testes unitários de sanitização e validação (`validadores.test.js`):**
   - Remoção de espaços extras e caracteres de controle invisíveis (`sanitizarTexto`) e conversão numérica com suporte a vírgula decimal (`converterNumero`).
   - Validação completa de categorias, cursos (incluindo cursos gratuitos com preço `0`, limites máximos e validação de categoria/professor existentes), pessoas (formato de e-mail, duplicidade case-insensitive, perfis permitidos e edição do próprio registro), matrículas (bloqueio de cursos em rascunho e matrículas duplicadas), módulos e aulas.
3. **Testes unitários de regras de negócio (`regrasNegocio.test.js`):**
   - Cálculo de `proximaOrdem` resiliente a exclusões intermediárias.
   - Bloqueio de exclusão de categorias vinculadas a cursos (`verificarExclusaoCategoria`).
   - Bloqueio de exclusão de pessoas vinculadas a cursos, matrículas ou assinaturas financeiras (`verificarExclusaoUsuario`).
   - Alternância de conclusão de matrícula invalidando certificado ao reabrir (`aplicarAlternanciaConclusao`).
   - Emissão de certificado restrita a matrículas concluídas e existentes (`aplicarEmissaoCertificado`).
   - Cálculo seguro de receitas confirmadas e pendentes (`calcularReceitas`).
4. **Testes de integração do contexto de dados (`DadosContext.test.js`):**
   - Operações CRUD completas de categorias, cursos, módulos, aulas, pessoas e matrículas sobre o `DadosProvider`.
   - Proteção contra sobrescrita acidental de `id` em atualizações e rejeição de payloads inválidos.
   - Remoção em cascata de módulos, aulas e matrículas ao remover um curso, e remoção de aulas ao remover um módulo.
   - Ciclo completo de matrícula → tentativa bloqueada de certificação em andamento → conclusão → emissão de certificado → reabertura com invalidação automática do certificado.
   - Alternância de assinaturas e registro de pagamentos refletindo imediatamente nas consultas `receitaConfirmada()` e `receitaPendente()`.
5. **Testes de componentes reutilizáveis e feedback (`componentes.test.js`):**
   - Renderização, acessibilidade e interações de `Botao` (normal, secundário, desabilitado, carregando e fallback de variante), `BotaoFlutuante`, `CampoTexto` (foco, digitação, ajuda e erro), `CampoSelecao` (seleção de chips, erro e estado vazio), `Cartao`, `Etiqueta`, `TituloSecao`, `EstadoVazio`, `Tela`, `Grade`, `Trilha`, `CartaoMetrica` e `LinhaLista` (incluindo diálogo de confirmação `Alert.alert` antes de excluir).
   - Exibição, substituição, temporizador e erro de uso fora do provedor em `FeedbackContext`.
6. **Testes funcionais das telas (`telas.test.js`):**
   - Exercício das 13 telas com provedores reais (`DadosProvider` + `FeedbackProvider`): métricas e atalhos do `PainelScreen`, busca/filtros/exclusão em `CursosScreen`, visualização e tratamento de registro removido em `CursoDetalheScreen`, criação/edição/validação em `CursoFormScreen`, acordeão de módulos e aulas em `ModulosScreen`, listagem/bloqueio/criação/edição em `CategoriasScreen` e `CategoriaFormScreen`, filtro por perfil/proteção de vínculos/cadastro em `UsuariosScreen` e `UsuarioFormScreen`, filtros/conclusão/matrícula/emissão de certificado em `MatriculasScreen`, `MatriculaFormScreen` e `CertificadoScreen`, e gestão de planos/assinaturas/pagamentos em `FinanceiroScreen`.
7. **Teste integrado da aplicação e navegação (`navegacao.test.js`):**
   - Montagem do componente raiz `App` com `NavigationContainer`, abas inferiores e pilhas nativas, navegando pelas cinco abas (`Painel`, `Cursos`, `Matrículas`, `Pessoas`, `Financeiro`) e abrindo telas internas de criação e edição nas pilhas.

---

## 6. Identificação dos arquivos e módulos testados

A coleta de cobertura abrange **todos os arquivos de código-fonte da aplicação** (`App.js` e `src/**/*.js`, sem exclusão artificial de telas, contextos ou navegação):

- **Entrada e navegação:** `App.js`, `src/navigation/index.js`
- **Tema e dados iniciais:** `src/theme/index.js`, `src/data/seed.js`
- **Utilitários e regras de domínio:** `src/utils/formatadores.js`, `src/utils/validadores.js`, `src/utils/regrasNegocio.js`
- **Contextos:** `src/context/DadosContext.js`, `src/context/FeedbackContext.js`
- **Componentes:** `src/components/Botao.js`, `src/components/BotaoFlutuante.js`, `src/components/CampoSelecao.js`, `src/components/CampoTexto.js`, `src/components/Cartao.js`, `src/components/LinhaLista.js`, `src/components/Tela.js`, `src/components/Trilha.js`
- **Telas:** `PainelScreen.js`, `CursosScreen.js`, `CursoDetalheScreen.js`, `CursoFormScreen.js`, `ModulosScreen.js`, `CategoriasScreen.js`, `CategoriaFormScreen.js`, `UsuariosScreen.js`, `UsuarioFormScreen.js`, `MatriculasScreen.js`, `MatriculaFormScreen.js`, `CertificadoScreen.js`, `FinanceiroScreen.js`

---

## 7. Resultado real da execução dos testes

Comando executado em `my-app/`: `npm run test:coverage` (e `npm test`).

- **Suítes de teste executadas:** `7` (`7` aprovadas, `0` reprovadas)
- **Total de testes executados:** `48` (`48` aprovados, `0` reprovados)
- **Snapshots:** `0`

Suítes aprovadas:
- `PASS src/__tests__/formatadores.test.js`
- `PASS src/__tests__/validadores.test.js`
- `PASS src/__tests__/regrasNegocio.test.js`
- `PASS src/__tests__/DadosContext.test.js`
- `PASS src/__tests__/componentes.test.js`
- `PASS src/__tests__/telas.test.js`
- `PASS src/__tests__/navegacao.test.js`

---

## 8. Percentuais reais de cobertura

Resultados globais medidos pelo Jest (`--coverage`) sobre todo o código-fonte:

| Métrica | Cobertura obtida | Meta mínima da Etapa 8 | Status |
|---|---|---|---|
| **Statements** | **97.00%** | 70.00% | Atingida (+27.00 p.p.) |
| **Branches** | **86.05%** | 70.00% | Atingida (+16.05 p.p.) |
| **Functions** | **92.64%** | 70.00% | Atingida (+22.64 p.p.) |
| **Lines** | **96.51%** | 70.00% | Atingida (+26.51 p.p.) |

Detalhamento real por diretório/camada:

| Camada / Diretório | % Statements | % Branches | % Functions | % Lines |
|---|---|---|---|---|
| `App.js` | 100.00% | 100.00% | 100.00% | 100.00% |
| `src/components/` | 100.00% | 88.97% | 100.00% | 100.00% |
| `src/context/` (`DadosContext` = 100% em tudo) | 100.00% | 98.48% | 100.00% | 100.00% |
| `src/data/` | 100.00% | 100.00% | 100.00% | 100.00% |
| `src/navigation/` | 100.00% | 100.00% | 100.00% | 100.00% |
| `src/screens/` | 93.07% | 78.03% | 84.39% | 92.30% |
| `src/theme/` | 100.00% | 100.00% | 100.00% | 100.00% |
| `src/utils/` | 100.00% | 92.95% | 100.00% | 100.00% |

---

## 9. Mecanismo de lint e análise estática utilizado

Foi configurado o **ESLint `9.39.5`** com a configuração oficial do ecossistema Expo **`eslint-config-expo` `57.0.2`** no formato Flat Config (`my-app/eslint.config.js`), cobrindo todos os arquivos `.js`/`.jsx` do aplicativo e das suítes de teste:

- Regras de React e **React Hooks** (`react-hooks/rules-of-hooks`, `react-hooks/exhaustive-deps` e verificações de acesso seguro a refs durante renderização do React 19).
- Detecção de importações duplicadas e problemas de resolução de módulos (`eslint-plugin-import`).
- Regras de consistência e qualidade JavaScript: `no-unused-vars` (erro), `no-var` (erro), `prefer-const` (erro) e `eqeqeq` (erro).
- Reconhecimento explícito dos globais do Jest apenas em arquivos de teste (`**/__tests__/**`, `**/*.test.js`, `jest.setup.js`).
- Apenas diretórios gerados (`node_modules/`, `.expo/`, `coverage/`, `dist/`, `build/`, `web-build/`) são ignorados.

---

## 10. Resultado da execução do lint

Na primeira execução real de `npm run lint`, o ESLint identificou **6 problemas reais** no código existente:
1. `src/context/FeedbackContext.js`: importação `View` não utilizada (`no-unused-vars`).
2. `src/context/FeedbackContext.js`: acesso a `.current` de `useRef(new Animated.Value(0))` durante a renderização (`react-hooks/refs`), além de recriação desnecessária do objeto de valor do `Provider` a cada renderização.
3. `src/screens/CursosScreen.js`: módulo `react-native` importado duas vezes no mesmo arquivo (`import/no-duplicates`).
4. `src/screens/ModulosScreen.js`: token `raio` importado sem uso (removido durante a refatoração).

Todos os pontos foram corrigidos no código-fonte (sem desativar regras). Após as correções, a execução de `npm run lint` (`eslint .`) finalizou com **código de saída `0`, `0` erros e `0` avisos**.

---

## 11. Principais melhorias de organização e separação de responsabilidades

Sem alterar a navegação nem a experiência visual, foram realizadas refatorações pontuais e justificadas:

- **Extração de formatadores (`src/utils/formatadores.js`):** eliminou a duplicação da função `moeda` (antes repetida em `PainelScreen`, `CursoDetalheScreen` e `FinanceiroScreen`) e das conversões `new Date(...).toLocaleDateString('pt-BR')` (antes repetidas em `MatriculasScreen`, `CertificadoScreen` e `FinanceiroScreen`), corrigindo o deslocamento de 1 dia causado pela interpretação UTC de datas `YYYY-MM-DD` em fusos negativos como `America/Sao_Paulo` e tratando valores inválidos com segurança.
- **Isolamento de validações (`src/utils/validadores.js`):** moveu a lógica de sanitização, limites de tamanho e validação de formulários que estava acoplada dentro de `CursoFormScreen`, `CategoriaFormScreen`, `UsuarioFormScreen`, `MatriculaFormScreen` e `ModulosScreen` para funções puras testáveis isoladamente.
- **Centralização das regras de integridade (`src/utils/regrasNegocio.js` + `src/context/DadosContext.js`):**
  - As restrições de exclusão de categorias com cursos e de pessoas com vínculos passaram a ser aplicadas pelo próprio `DadosContext` (`excluirCategoria`, `excluirUsuario` e `crud*.remover`), incluindo a verificação de **assinaturas financeiras** ao excluir pessoas (lacuna existente anteriormente).
  - `emitirCertificado` passou a exigir que a matrícula esteja concluída (`concluida === true`), bloqueando emissões inconsistentes.
  - `proximaOrdem` passou a calcular `max(ordem) + 1` em vez de `length + 1`, evitando colisão de numeração ao excluir módulos ou aulas intermediários.
  - Componentes (`Botao`, `Etiqueta`) e telas (`CursoDetalheScreen`, `ModulosScreen`, `CertificadoScreen`) receberam fallbacks defensivos para parâmetros/props opcionais ou inesperados.

---

## 12. Dependências adicionadas e justificativas

Nenhuma dependência de produção (`dependencies`) foi adicionada ao bundle final do aplicativo. Foram adicionadas exclusivamente `devDependencies` compatíveis com **Expo SDK 57**, **React 19.2.3** e **React Native 0.86.3**:

| Pacote (`devDependencies`) | Versão no `package.json` | Justificativa técnica |
|---|---|---|
| `jest` | `^29.7.0` | Executor de testes e coletor de cobertura compatível com `jest-expo` SDK 57. |
| `jest-expo` | `~57.0.5` | Preset oficial do Expo SDK 57 para transformar módulos React Native/Expo no ambiente Jest. |
| `@testing-library/react-native` | `^14.1.1` | Biblioteca padrão para testes de componentes e telas centrados em acessibilidade e interação real do usuário, compatível com React 19. |
| `eslint` | `^9.39.5` | Motor de análise estática para inspeção de erros, variáveis não usadas e padrões de código. |
| `eslint-config-expo` | `~57.0.2` | Conjunto oficial de regras do Expo SDK 57 para React, React Native, React Hooks e imports. |

---

## 13. Instruções para executar os testes e ferramentas de qualidade

Todos os comandos devem ser executados a partir do diretório `my-app/`:

```bash
cd my-app

# Instalar dependências
npm install

# Executar todos os testes automatizados
npm test

# Executar testes em modo observação (desenvolvimento)
npm run test:watch

# Executar testes com relatório completo de cobertura
npm run test:coverage

# Executar análise estática (ESLint)
npm run lint

# Executar ESLint aplicando correções automáticas
npm run lint:fix

# Iniciar servidor de desenvolvimento Expo
npm start
```

---

## 14. Limitações técnicas que permaneceram

- **Persistência e backend:** a aplicação permanece operando em memória (`seed.js` + `DadosContext`), conforme escopo definido pelo projeto até esta etapa; ao reiniciar o app, os dados retornam ao estado inicial.
- **Autenticação e controle de acesso:** não há tela de login, controle de permissões por perfil nem emissão/armazenamento de tokens.
- **Exportação física de certificados:** o certificado é validado e exibido em modal acessível na interface, sem geração de PDF.
- **Validação em emulador/dispositivo físico neste ambiente:** a validação automatizada incluiu os 48 testes em Jest/RNTL, checagem da configuração pública do Expo (`npx expo config --type public`) e compilação completa do bundle de produção Android pelo Metro Bundler (`npx expo export --platform android`). A inspeção visual interativa em aparelho físico ou emulador Android/iOS depende de ambiente gráfico com Expo Go ou Android Studio/Xcode disponível.
