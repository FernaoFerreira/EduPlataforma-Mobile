# EduPlataforma Mobile

Porte mobile da **[Plataforma de Cursos Online](https://github.com/FernaoFerreira/Plataforma-de-Cursos-Online)**, desenvolvido para a disciplina de **Tecnologia de Construção de Software**.

## Sobre o projeto

A Plataforma de Cursos Online é um painel administrativo web para gestão de cursos EAD, construído como uma SPA em React + Vite, com React Router, Axios e JSON Server como backend simulado. Ele reúne o cadastro de cursos, categorias, módulos e aulas, usuários, matrículas e o controle financeiro da operação.

Este repositório traz o **EduPlataforma Mobile**: o mesmo domínio reconstruído como aplicativo nativo em React Native/Expo, evoluindo incrementalmente até contemplar persistência local, integração com backend REST e API externa pública, preferências globais, recursos nativos do dispositivo, segurança de comunicação/dados, análise estática e testes automatizados com cobertura medida.

## Problema que resolve

Quem administra uma plataforma EAD depende de um painel web no computador para tarefas curtas do dia a dia: conferir quantas matrículas entraram, consultar um aluno, ver o resumo financeiro, liberar e compartilhar um certificado. O EduPlataforma Mobile leva as operações essenciais para o celular, com interface pensada para toque, uso com uma mão e funcionamento tanto online quanto offline.

## Funcionalidades

| Módulo | Situação no app |
|---|---|
| Painel com métricas de cursos, pessoas, matrículas e receita | implementado (Etapas 2–3) |
| CRUD de categorias, com bloqueio de exclusão quando há cursos vinculados | implementado (Etapas 2–8) |
| CRUD de cursos, com seleção de categoria e professor e controle de publicação | implementado (Etapas 2–8) |
| CRUD de pessoas (administrador, professor, aluno), com proteção de vínculos | implementado (Etapas 2–8) |
| Módulos e aulas em hierarquia por curso | implementado (Etapas 2–8) |
| Matrículas, marcação de conclusão e emissão validada de certificado | implementado (Etapas 2–8) |
| Planos, assinaturas e registro de pagamentos | implementado (Etapas 2–8) |
| Dashboard financeiro: indicadores, gráficos interativos e filtros de período | implementado |
| Feedback tátil (`expo-haptics`) nas interações, com opção global em Configurações | implementado |
| Busca e filtros nas listagens | implementado (Etapas 2–3) |
| Persistência local de dados no dispositivo (`AsyncStorage`) | implementado (Etapa 4) |
| Integração com backend JSON Server, escrita dual e modo online/offline | implementado (Etapa 5) |
| Integração com API externa Open Library sobre HTTPS para bibliografia | implementado (Etapa 6) |
| Estado global compartilhado (`PreferenciasContext`: tema claro/escuro, aluno ativo, bibliografia) | implementado (Etapa 7) |
| Tema escuro aplicado a todas as telas e componentes, com modo automático (segue o sistema) | implementado |
| Tela própria de Configurações (aparência, preferências e informações do app) | implementado |
| Recursos nativos (`Share API`, `PermissionsAndroid`, `Vibration`, exportação local) | implementado (Etapa 7) |
| Segurança de transporte/dados, ESLint 9 e suíte Jest + RNTL (cobertura > 75%) | implementado (Etapa 8) |

## Arquitetura

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                                 React Native / Expo                                    │
│  ┌───────────────────────┐                                                             │
│  │ PreferenciasContext   │ ──(tema claro/escuro/sistema, aluno, bibliografia)┐         │
│  │ (AsyncStorage)        │                                                   │         │
│  └───────────────────────┘                                                   │         │
│        │                                                                     │         │
│        ▼                                                                     ▼         │
│  ┌────────────┐  ┌──────────────┐  ┌──────────────┐                    ┌─────────────┐ │
│  │  Screens   │→ │ DadosContext │→ │  api.js      │───→ JSON Server    │ dispositivo │ │
│  │  (14 telas)│  │  + utils/    │  │ (HTTPS/local)│     (porta 3000)   │ (Share API, │ │
│  └─────┬──────┘  │  (regras +   │  └──────────────┘                    │ Permissions,│ │
│        │         │  validações) │→ ┌──────────────┐                    │ Vibration)  │ │
│        │         └──────────────┘  │ storage.js   │                    └──────┬──────┘ │
│        │                           │ (AsyncStorage)│                          │        │
│        ▼                           └──────────────┘                          ▼        │
│  ┌──────────────┐                                                     ┌─────────────┐ │
│  │ livrosApi.js │─────────────────────────────────→ Open Library API  │ Sistema Op. │ │
│  │ (HTTPS)      │                                   (search.json)     │ (Android/iOS│ │
│  └──────────────┘                                                     └─────────────┘ │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

## Tecnologias e ferramentas utilizadas

**Aplicativo mobile:**
- React `19.3.0` e React Native `0.88.1`
- Expo SDK `58` (`~58.1.1`)
- `@react-native-async-storage/async-storage` `2.2.0` (cache e persistência local de dados de domínio e preferências)
- `expo-haptics` `~58.0.8` (feedback tátil centralizado em `src/services/haptics.js`)
- `react-native-svg` `15.16.0` (base dos gráficos próprios do dashboard financeiro, sem biblioteca de gráficos de terceiros)
- React Navigation `6` — `@react-navigation/bottom-tabs` (abas) e `@react-navigation/native-stack` (pilhas)
- React Context API (`DadosContext`, `PreferenciasContext` e `FeedbackContext`)
- JavaScript (sem bibliotecas de UI de terceiros: todos os componentes são próprios)

**Backend local e serviço externo:**
- JSON Server `0.17.3` — API REST local de desenvolvimento a partir de `db.json` (9 endpoints)
- Open Library Search API (`https://openlibrary.org/search.json`) — consulta pública via HTTPS

**Qualidade de código e testes automatizados:**
- **Jest `30` + `jest-expo` (`~58.0.16`) + `@testing-library/react-native` (`^14.1.1`)** — 11 suítes / 97 testes automatizados com coleta de cobertura
- **Node.js Test Runner (`node:test`)** — 5 suítes `.mjs` / 55 testes complementares de serviços
- **ESLint `9` + `eslint-config-expo` (`~58.0.4`)** — análise estática em Flat Config para React, React Hooks, imports e JavaScript

## Estrutura do projeto

```text
EduPlataforma-Mobile/
├── .gitignore                        Proteção contra versionamento de segredos, chaves e cobertura
├── README.md                         Visão geral e instruções de uso
├── docs/
│   ├── etapa-02.md                   Protótipo de interface
│   ├── etapa-03.md                   Navegação, UX e acessibilidade
│   ├── etapa-04.md                   Persistência local de dados
│   ├── etapa-05.md                   Primeira versão funcional com backend
│   ├── etapa-06.md                   Integração com API ou serviço externo
│   ├── etapa-07.md                   Estado global e recursos nativos do dispositivo
│   ├── etapa-08.md                   Segurança, testes automatizados e qualidade de código
│   ├── tema-e-configuracoes.md       Correção do tema escuro e tela de Configurações
│   └── financeiro-e-haptics.md       Dashboard financeiro e feedback tátil
└── my-app/
    ├── .env.example                  Modelo de variáveis públicas de ambiente (URLs de API)
    ├── App.js                        Ponto de entrada; monta os provedores e a navegação
    ├── app.json                      Configuração do projeto Expo (incluindo android.package)
    ├── eas.json                      Perfis de build EAS (preview em APK e production em AAB)
    ├── db.json / db.original.json    Base de dados local do JSON Server (9 coleções)
    ├── eslint.config.js              Configuração do ESLint 9 (Flat Config)
    ├── jest.config.js                Configuração do Jest e piso mínimo de cobertura (70%)
    ├── jest.setup.js                 Mocks e isolamento do ambiente de testes
    ├── src/
    │   ├── theme/
    │   │   ├── index.js              Tokens de cor (claro/escuro), espaço, tipografia e alvos
    │   │   └── useTema.js            Hooks useTema/useEstilos: estilos do tema ativo
    │   ├── data/seed.js              Dados iniciais fictícios de demonstração
    │   ├── utils/
    │   │   ├── formatadores.js       Formatação segura de moeda (BRL) e datas ISO
    │   │   ├── validadores.js        Sanitização e validação pura de formulários e entidades
    │   │   ├── regrasNegocio.js      Integridade referencial, ordenação e regras de domínio
    │   │   └── financeiro.js         Cálculos do dashboard (indicadores, séries, períodos)
    │   ├── services/
    │   │   ├── api.js                Cliente HTTP/HTTPS REST com validação de transporte e caminho
    │   │   ├── livrosApi.js          Cliente HTTPS para a Open Library API
    │   │   ├── storage.js            Persistência AsyncStorage com bloqueio de chaves sensíveis
    │   │   ├── dispositivo.js        Share API, PermissionsAndroid, Vibration e exportação local
    │   │   └── haptics.js            Feedback tátil centralizado (expo-haptics)
    │   ├── context/
    │   │   ├── DadosContext.js       Estado, CRUD protegido, escrita dual (backend + local)
    │   │   ├── PreferenciasContext.js Fonte única das preferências: tema, bibliografia, aluno ativo
    │   │   └── FeedbackContext.js    Avisos visuais e acessíveis de confirmação e erro
    │   ├── components/               11 módulos de componentes reutilizáveis (incluindo Graficos.js)
    │   ├── navigation/index.js       Abas inferiores + pilhas nativas + Configurações acima das abas
    │   ├── screens/                  14 telas da aplicação (incluindo ConfiguracoesScreen)
    │   └── __tests__/                11 suítes Jest + React Native Testing Library (97 testes)
    └── test/                         5 suítes complementares no Node Test Runner (55 testes)
```

## Instalação e execução

Pré-requisitos: **Node.js 20+** (recomendado 20.19+ ou 22/24 LTS) e o aplicativo **Expo Go** no celular, ou um emulador Android/iOS configurado.

### 1. Instalar dependências

```bash
git clone https://github.com/FernaoFerreira/EduPlataforma-Mobile.git
cd EduPlataforma-Mobile/my-app
npm install
```

*(Opcional)* Copie `.env.example` para `.env` caso queira apontar `EXPO_PUBLIC_API_URL` para outro endereço.

### 2. Iniciar o backend local (opcional — o app possui modo offline automático)

```bash
npm run server
```

### 3. Executar a aplicação mobile

```bash
npm start
# ou: npx expo start
```

### 4. Executar os testes automatizados e cobertura

```bash
# Suíte principal Jest + React Native Testing Library
npm test

# Gerar relatório completo de cobertura (Statements, Branches, Functions e Lines)
npm run test:coverage

# Suíte complementar Node.js (serviços das Etapas 4 a 7)
npm run test:node
```

### 5. Executar a análise estática (ESLint)

```bash
npm run lint
npm run lint:fix
```

### 6. Gerar instalador Android (`.apk`) via EAS Build

```bash
npx eas-cli login
npx eas-cli build --platform android --profile preview
```

## Resumo das medidas de segurança

- **Informações sensíveis e variáveis de ambiente:** Não há senhas, tokens, chaves privadas ou segredos hardcoded no repositório. Os dados de `seed.js` e `db.json` são fictícios (`@exemplo.com`). Endereços de serviços podem ser configurados via `EXPO_PUBLIC_API_URL` e `EXPO_PUBLIC_OPENLIBRARY_URL` (documentados em `my-app/.env.example`), enquanto `.gitignore` impede o versionamento de `.env`, `.env.*`, chaves de assinatura mobile (`*.keystore`, `*.jks`, `*.p12`, `*.p8`, `*.key`) e relatórios `coverage/`.
- **Comunicação segura (HTTPS):** `validarUrlSegura` em `src/services/api.js` e `src/services/livrosApi.js` **exige `https://` para qualquer servidor remoto** (como `https://openlibrary.org`), bloqueando conexões `http://` externas inseguras e permitindo `http://` exclusivamente para loopback local de desenvolvimento (`localhost`, `127.0.0.1`, `10.0.2.2`). Segmentos de URL REST são sanitizados contra *path traversal*, e links externos abertos com `Linking.openURL` exigem prefixo `https://`.
- **Tokens e armazenamento local:** A aplicação não implementa autenticação nem emite tokens atualmente. O `AsyncStorage` é usado apenas para coleções de domínio e preferências visuais, e `validarChaveNaoSensivel` em `src/services/storage.js` bloqueia explicitamente a gravação de chaves de token, senha ou segredo em `AsyncStorage` (orientando o uso de `expo-secure-store` caso autenticação seja introduzida futuramente).
- **Validação e integridade de dados:** `src/utils/validadores.js` e `src/utils/regrasNegocio.js` garantem sanitização de entradas, limites seguros, bloqueio de exclusão de categorias/pessoas com vínculos (cursos, matrículas e assinaturas), cascata em exclusões de cursos/módulos e exigência de matrícula concluída antes da emissão de certificado.

## Limitações conhecidas

- **Sincronização sem detecção de conflitos:** alterações feitas offline ficam numa fila (`@eduplataforma:fila`) e são enviadas em ordem quando a conexão volta; os dados do servidor só substituem os locais quando não há nada pendente nem recusado. Se outro cliente alterar o mesmo registro, vale a última gravação enviada.
- **Ordem de referências na fila:** a compactação mantém um `POST` pendente na sua posição original ao combiná-lo com edições posteriores do mesmo registro. Se ele passar a referenciar um registro criado depois (ex.: curso apontando para uma categoria nova), a referência pode chegar ao servidor antes do registro referenciado. Com o JSON Server isso não causa erro, porque ele não valida chaves estrangeiras.
- **Restauração só no aparelho:** "Restaurar dados de exemplo" descarta as alterações pendentes e recusadas e restaura apenas o armazenamento local; com o servidor conectado, os dados dele voltam na próxima sincronização.
- **Sem autenticação nem controle de acesso por papéis (RBAC):** o atributo `perfil` em Pessoas classifica registros do domínio, sem restringir rotas.
- **Formato do certificado:** exportação local gera comprovante digital estruturado JSON e compartilhamento textual nativo, sem renderização vetorial em PDF.
- **Ícones textuais** nas abas para manter o projeto enxuto e sem bibliotecas visuais extras.
- **Histórico financeiro limitado ao modelo de dados:** pagamentos não têm status "Cancelado" nos dados de exemplo, pagamentos antigos não têm data de recebimento (usa-se o vencimento) e assinaturas não guardam data de cancelamento; por isso o dashboard mostra novas assinaturas, mas não a evolução das ativas. Detalhes em [`docs/financeiro-e-haptics.md`](docs/financeiro-e-haptics.md).

## Documentação das etapas

- [`docs/etapa-02.md`](docs/etapa-02.md) — protótipo de interface e responsividade
- [`docs/etapa-03.md`](docs/etapa-03.md) — estrutura de navegação, UX e acessibilidade
- [`docs/etapa-04.md`](docs/etapa-04.md) — persistência local de dados com `AsyncStorage`
- [`docs/etapa-05.md`](docs/etapa-05.md) — integração com backend JSON Server e fallback offline
- [`docs/etapa-06.md`](docs/etapa-06.md) — integração com API externa Open Library
- [`docs/etapa-07.md`](docs/etapa-07.md) — estado global (`PreferenciasContext`) e recursos nativos
- [`docs/etapa-08.md`](docs/etapa-08.md) — segurança, testes automatizados, cobertura e qualidade de código (ESLint)
- [`docs/tema-e-configuracoes.md`](docs/tema-e-configuracoes.md) — correção do tema escuro e tela de Configurações
- [`docs/financeiro-e-haptics.md`](docs/financeiro-e-haptics.md) — dashboard financeiro e feedback tátil

## Autor

Fernão Queiroz Ferreira — Ciência da Computação, PUC Goiás.
