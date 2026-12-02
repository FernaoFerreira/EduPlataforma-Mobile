# Etapa 8 — Segurança, Testes e Qualidade de Código

Versão da entrega: tag Git `etapa-08` (unificada sobre todas as funcionalidades das Etapas 2 a 7).

---

## 1. Objetivo da etapa

Consolidar a segurança, a confiabilidade e a manutenibilidade do **EduPlataforma Mobile** sobre a arquitetura completa acumulada até a Etapa 7 (persistência com `AsyncStorage`, integração com backend JSON Server, consumo da Open Library API, `PreferenciasContext` e recursos nativos do dispositivo), atuando em quatro eixos:

1. **Segurança real e proporcional:** proteção contra versionamento de arquivos sensíveis, variáveis de ambiente para endereços de API, imposição de `HTTPS` para serviços remotos, sanitização de URLs/entradas, bloqueio preventivo contra gravação de credenciais em `AsyncStorage` e reforço da integridade referencial do CRUD.
2. **Testes automatizados com cobertura medida:** estruturação de suíte com Jest 29, `jest-expo` e React Native Testing Library cobrindo utilitários, regras de negócio, serviços de rede/armazenamento/dispositivo, contextos, componentes, telas e navegação integrada, superando a meta de 70% nas quatro métricas, além de preservar os testes `.mjs` das etapas anteriores.
3. **Organização e separação de responsabilidades:** extração de validações, formatadores e regras puras de negócio para `src/utils/`, reduzindo duplicação e acoplamento nas telas e contextos.
4. **Análise estática de código:** configuração ativa do ESLint 9 com `eslint-config-expo` e correção de todos os erros e avisos identificados no código.

---

## 2. Informações sensíveis existentes na aplicação e como são protegidas

Após inspeção integral do código-fonte, configurações (`app.json`, `eas.json`, `package.json`, `db.json`) e histórico do repositório:

- **Ausência de credenciais reais no código:** não existem senhas, chaves privadas, tokens ou chaves de API hardcoded. A API pública da Open Library não requer chave de autenticação, e os registros em `src/data/seed.js` e `db.json` contêm apenas nomes fictícios com o domínio reservado RFC 2606 `@exemplo.com`.
- **Externalização de configurações por ambiente (`my-app/.env.example`):** os endereços dos serviços de rede passaram a aceitar variáveis públicas do Expo (`EXPO_PUBLIC_API_URL` em `src/services/api.js` e `EXPO_PUBLIC_OPENLIBRARY_URL` em `src/services/livrosApi.js`), documentadas em `my-app/.env.example` com aviso explícito para nunca inserir segredos privados em variáveis `EXPO_PUBLIC_*`.
- **Proteção no `.gitignore`:** atualizado para ignorar `.env` e qualquer variação `.env.*` (exceto `!.env.example`), artefatos de assinatura e serviços mobile (`*.keystore`, `*.jks`, `*.p8`, `*.p12`, `*.key`, `*.mobileprovision`, `google-services.json`, `GoogleService-Info.plist`), `android/local.properties` (corrigindo a barra final anterior) e os diretórios de cobertura (`coverage/` e `my-app/coverage/`).

---

## 3. Estratégia de comunicação segura

Foram auditadas todas as comunicações externas presentes na aplicação (`src/services/api.js`, `src/services/livrosApi.js` e `Linking.openURL` em `CursoDetalheScreen.js`):

- **Serviço externo real (Open Library API — `src/services/livrosApi.js`):** utiliza exclusivamente **`https://openlibrary.org`** (e `https://covers.openlibrary.org` para capas). A função `configurarUrlBaseLivros` passa por `validarUrlSegura`, bloqueando qualquer tentativa de apontar para domínios externos em `http://`.
- **Backend REST (`src/services/api.js`):** implementada a função `validarUrlSegura(url)`:
  - **Exige obrigatoriamente `https://` para qualquer host remoto/produção**, lançando erro explícito caso uma URL `http://` externa seja configurada.
  - Permite `http://` **unicamente** para endereços de *loopback* local de desenvolvimento (`localhost`, `127.0.0.1`, `[::1]` e `10.0.2.2` do emulador Android para acesso ao JSON Server local na porta `3000`).
- **Prevenção de injeção de caminho e parâmetros:** `sanitizarCaminho` em `api.js` valida endpoints e aplica `encodeURIComponent` em identificadores, bloqueando sequências `..` ou barras indevidas; `livrosApi.js` codifica `termo` e `limite` com `encodeURIComponent` e limita `limite` ao intervalo `[1, 25]`.
- **Abertura segura de links externos:** `abrirLinkSeguro` em `CursoDetalheScreen.js` verifica prefixo `https://` antes de acionar `Linking.openURL`.

---

## 4. Estratégia de armazenamento e utilização de tokens ou credenciais

- **Condição arquitetural atual:** a aplicação **não possui autenticação de usuários nem emissão de tokens de sessão** (conforme documentado desde as etapas anteriores, não foi criada autenticação artificial apenas para simular uso de tokens).
- **Uso seguro do `AsyncStorage` (`src/services/storage.js`):** o `@react-native-async-storage/async-storage` armazena apenas coleções públicas do domínio educacional, preferências visuais (`tema`, `exibirBibliografia`, `alunoAtivoId`, `notificacoesHabilitadas`) e metadados de certificados exportados.
- **Guarda preventiva contra armazenamento inseguro de credenciais:** foi implementada e testada a função `validarChaveNaoSensivel(chave)` em `src/services/storage.js`, acionada em toda chamada a `salvarItem`. Qualquer tentativa de gravar chaves contendo `token`, `secret`, `password`, `senha`, `apikey`, `api_key` ou `private_key` em `AsyncStorage` é imediatamente bloqueada com erro orientando o uso de `expo-secure-store` (Keychain no iOS / Keystore criptografado no Android).

---

## 5. Descrição dos testes automatizados desenvolvidos

A estrutura principal de testes foi implementada em `my-app/src/__tests__/` com **Jest 29**, **`jest-expo`** e **React Native Testing Library v14**, cobrindo todas as camadas do projeto:

1. **`formatadores.test.js`:** formatação monetária BRL (`formatarMoeda`) e formatação de datas ISO (`formatarData`) sem deslocamento de fuso horário UTC e com rejeição segura de datas inválidas (como `2026-02-31`) e entradas nulas/`NaN`.
2. **`validadores.test.js`:** sanitização de strings com remoção de caracteres de controle, conversão numérica com vírgula/ponto e validação completa de categorias, cursos, usuários, matrículas, módulos e aulas (incluindo limites máximos, duplicidades e bloqueio de matrícula em curso rascunho).
3. **`regrasNegocio.test.js`:** cálculo seguro de `proximaOrdem`, bloqueio de exclusão de categorias vinculadas a cursos, bloqueio de exclusão de pessoas vinculadas a cursos, matrículas ou assinaturas, alternância de conclusão com invalidação de certificado, emissão de certificado restrita a matrículas concluídas e cálculo de receitas.
4. **`servicos.test.js`:** validação de HTTPS e bloqueio de HTTP remoto/path traversal em `api.js`, CRUD REST completo e `carregarTodosDoBackend`, normalização e busca HTTPS na Open Library em `livrosApi.js`, persistência e bloqueio de chaves sensíveis em `storage.js`, recursos nativos (`vibrarDispositivo`, permissões, `Share`, `exportarCertificadoLocal`) em `dispositivo.js`, ciclo completo do `PreferenciasProvider` e inicialização assíncrona/sincronização/restauração do `DadosProvider`.
5. **`DadosContext.test.js`:** operações CRUD de categorias, cursos, módulos, aulas, pessoas e matrículas, proteção contra sobrescrita de `id`, exclusões em cascata, ciclo de conclusão/certificação, alternância de assinaturas e confirmação de pagamentos.
6. **`componentes.test.js`:** renderização, estados visuais, acessibilidade e interações de `Botao`, `BotaoFlutuante`, `CampoTexto`, `CampoSelecao`, `Cartao`, `Etiqueta`, `TituloSecao`, `EstadoVazio`, `LinhaLista` (com confirmação em `Alert.alert`), `Tela`, `Grade`, `Trilha`, `CartaoMetrica` e `FeedbackProvider`.
7. **`telas.test.js`:** fluxos completos nas 13 telas (`PainelScreen` incluindo sincronização, preferências e recursos nativos; `CursosScreen`; `CursoDetalheScreen` incluindo bibliografia Open Library e compartilhamento; `CursoFormScreen`; `ModulosScreen`; `CategoriasScreen`; `CategoriaFormScreen`; `UsuariosScreen`; `UsuarioFormScreen`; `MatriculasScreen`; `MatriculaFormScreen`; `CertificadoScreen` incluindo emissão, compartilhamento e exportação local; e `FinanceiroScreen`).
8. **`navegacao.test.js`:** montagem completa do `App` real (`SafeAreaProvider` + `PreferenciasProvider` + `DadosProvider` + `FeedbackProvider` + `NavigationContainer`) e navegação pelas 5 abas e pilhas internas de formulários e edições.

Adicionalmente, as 5 suítes em `my-app/test/*.test.mjs` (`node:test`) criadas nas Etapas 4 a 7 foram mantidas e atualizadas para `https://`, permanecendo 100% operacionais via `npm run test:node`.

---

## 6. Identificação dos arquivos e módulos testados

A coleta de cobertura do Jest (`collectCoverageFrom` em `jest.config.js`) inclui **todos os arquivos de código-fonte** (`App.js` e `src/**/*.js`), sem exclusões artificiais:

- **Entrada e navegação:** `App.js`, `src/navigation/index.js`
- **Tema e dados iniciais:** `src/theme/index.js`, `src/data/seed.js`
- **Utilitários e domínio (`src/utils/`):** `formatadores.js`, `validadores.js`, `regrasNegocio.js`
- **Serviços (`src/services/`):** `api.js`, `livrosApi.js`, `storage.js`, `dispositivo.js`
- **Contextos (`src/context/`):** `DadosContext.js`, `PreferenciasContext.js`, `FeedbackContext.js`
- **Componentes (`src/components/`):** `Botao.js`, `BotaoFlutuante.js`, `CampoSelecao.js`, `CampoTexto.js`, `Cartao.js`, `LinhaLista.js`, `Tela.js`, `Trilha.js`
- **Telas (`src/screens/`):** todas as 13 telas da aplicação

---

## 7. Resultado real da execução dos testes

- **Suíte principal Jest (`npm run test:coverage`):**
  - **Suítes executadas:** `8` (`8` aprovadas, `0` reprovadas)
  - **Testes executados:** `58` (`58` aprovados, `0` reprovados)
- **Suíte complementar Node (`npm run test:node`):**
  - **Testes executados:** `55` (`55` aprovados, `0` reprovados)

---

## 8. Percentuais reais de cobertura

Percentuais globais reais medidos pelo Jest (`--coverage`) sobre todo o código-fonte da aplicação unificada:

| Métrica | Cobertura real obtida | Meta mínima (Etapa 8) | Status |
|---|---|---|---|
| **Statements** | **87.40%** | 70.00% | Atingida (+17.40 p.p.) |
| **Branches** | **75.85%** | 70.00% | Atingida (+5.85 p.p.) |
| **Functions** | **84.51%** | 70.00% | Atingida (+14.51 p.p.) |
| **Lines** | **86.95%** | 70.00% | Atingida (+16.95 p.p.) |

Resumo por diretório medido pelo Jest:

| Camada / Diretório | % Statements | % Branches | % Functions | % Lines |
|---|---|---|---|---|
| `App.js` | 100.00% | 50.00% | 100.00% | 100.00% |
| `src/components/` | 100.00% | 89.05% | 100.00% | 100.00% |
| `src/context/` | 88.57% | 75.55% | 80.88% | 87.14% |
| `src/data/` | 100.00% | 100.00% | 100.00% | 100.00% |
| `src/navigation/` | 100.00% | 100.00% | 100.00% | 100.00% |
| `src/screens/` | 84.12% | 72.28% | 78.73% | 83.47% |
| `src/services/` | 77.81% | 61.79% | 90.56% | 78.73% |
| `src/theme/` | 100.00% | 66.66% | 100.00% | 100.00% |
| `src/utils/` | 100.00% | 92.95% | 100.00% | 100.00% |

---

## 9. Mecanismo de lint e análise estática utilizado

Foi configurado o **ESLint `9.39.5`** com **`eslint-config-expo` `57.0.2`** em Flat Config (`my-app/eslint.config.js`), inspecionando todos os arquivos `.js`, `.jsx` e `.mjs` do aplicativo e das duas pastas de testes (`src/__tests__/` e `test/`), com regras ativas para:
- React e **React Hooks** (`react-hooks/rules-of-hooks`, `react-hooks/exhaustive-deps`, `react-hooks/refs`, `react-hooks/set-state-in-effect`);
- `no-unused-vars`, `no-var`, `prefer-const`, `eqeqeq` e `import/no-duplicates`.

---

## 10. Resultado da execução do lint

Durante a auditoria e unificação das etapas, a análise estática e revisão detectaram e permitiram corrigir problemas reais:
- **Erro de sintaxe JSX** preexistente em `CursoDetalheScreen.js` (fechamento duplicado de tag `</View>` após o bloco de ações na Etapa 7) e tokens de cor inexistentes (`cores.textoMudo` / `cores.texto`), substituídos pelos tokens reais `cores.textoSecundario` e `cores.tinta`.
- Acesso a `useRef(...).current` durante renderização em `FeedbackContext.js` e `DadosContext.js` (`react-hooks/refs`).
- Chamadas síncronas de `setState` dentro de `useEffect` em `CursoDetalheScreen.js` (`react-hooks/set-state-in-effect`).
- Importações duplicadas ou não utilizadas em `FeedbackContext.js`, `CursosScreen.js`, `PainelScreen.js`, `ModulosScreen.js` e nos testes `test/*.test.mjs`.

Após as correções, `npm run lint` (`eslint .`) executa com **código de saída `0`, `0` erros e `0` avisos**.

---

## 11. Principais melhorias de organização e separação de responsabilidades

- **`src/utils/formatadores.js`:** centralizou `formatarMoeda` e `formatarData`, eliminando funções duplicadas em `PainelScreen`, `CursoDetalheScreen`, `FinanceiroScreen`, `MatriculasScreen`, `CertificadoScreen` e `dispositivo.js`, além de eliminar o bug de fuso horário UTC em datas `YYYY-MM-DD`.
- **`src/utils/validadores.js`:** desacoplou das telas de formulário toda a sanitização e validação de categorias, cursos, pessoas, matrículas, módulos e aulas.
- **`src/utils/regrasNegocio.js` + `DadosContext.js`:** unificou a integridade referencial diretamente no contexto (impedindo exclusão de categorias com cursos ou pessoas com cursos, matrículas ou assinaturas, protegendo `id` em edições, calculando `proximaOrdem` sem colisão e exigindo matrícula concluída antes da emissão de certificado) mantendo intacta a escrita dual `AsyncStorage` + JSON Server.

---

## 12. Dependências adicionadas e justificativas

Nenhuma dependência de produção foi adicionada na Etapa 8 (mantidas apenas as dependências reais das Etapas 2–7, incluindo `@react-native-async-storage/async-storage`). Em `devDependencies` foram adicionados:

| Pacote (`devDependencies`) | Versão | Justificativa |
|---|---|---|
| `jest` | `^29.7.0` | Executor de testes e coletor de cobertura de código. |
| `jest-expo` | `~57.0.5` | Preset oficial compatível com Expo SDK 57 e React Native 0.86. |
| `@testing-library/react-native` | `^14.1.1` | Testes de componentes, telas e navegação compatíveis com React 19. |
| `eslint` | `^9.39.5` | Motor de análise estática JavaScript/React. |
| `eslint-config-expo` | `~57.0.2` | Regras oficiais do Expo SDK 57 para React Native e React Hooks. |

---

## 13. Instruções para executar os testes e ferramentas de qualidade

No diretório `my-app/`:

```bash
cd my-app

# Instalar dependências
npm install

# Executar suíte principal Jest + RNTL
npm test

# Executar suíte Jest com relatório completo de cobertura (meta >= 70% automática)
npm run test:coverage

# Executar suíte complementar Node Test Runner (.mjs)
npm run test:node

# Executar análise estática ESLint
npm run lint

# Aplicar correções automáticas do ESLint
npm run lint:fix
```

---

## 14. Limitações técnicas que permaneceram

- **Sincronização unidirecional com JSON Server:** ao reconectar/sincronizar manualmente, os dados do servidor prevalecem sobre alterações locais não enviadas.
- **Ausência de autenticação e tokens:** por definição de escopo do projeto, não há login nem RBAC; a guarda em `storage.js` já impede uso indevido de `AsyncStorage` caso tokens sejam introduzidos futuramente com `expo-secure-store`.
- **Certificado sem renderização PDF:** a exportação local grava comprovante digital JSON estruturado e permite compartilhamento nativo via `Share API`.
- **Validação em emulador físico neste ambiente CLI:** validada por meio dos 58 testes Jest/RNTL, 55 testes Node, `npx expo config` e empacotamento completo do bundle Android com Metro Bundler (`npx expo export --platform android`).
