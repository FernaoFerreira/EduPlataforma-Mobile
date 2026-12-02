# EduPlataforma Mobile

Porte mobile da **[Plataforma de Cursos Online](https://github.com/FernaoFerreira/Plataforma-de-Cursos-Online)**, desenvolvido para a disciplina de **Tecnologia de Construção de Software**.

## Sobre o projeto

A Plataforma de Cursos Online é um painel administrativo web para gestão de cursos EAD, construído como uma SPA em React + Vite, com React Router, Axios e JSON Server como backend simulado. Ele reúne o cadastro de cursos, categorias, módulos e aulas, usuários, matrículas e o controle financeiro da operação.

Este repositório traz o **EduPlataforma Mobile**: o mesmo domínio reconstruído como aplicativo nativo em React Native/Expo. O objetivo acadêmico é comparar, na prática, a construção de uma aplicação web e a de uma aplicação mobile — o modelo de dados e as regras de negócio são preservados e isolados da camada de apresentação, enquanto a interface e o paradigma de navegação são projetados especificamente para dispositivos móveis.

## Problema que resolve

Quem administra uma plataforma EAD depende de um painel web no computador para tarefas curtas do dia a dia: conferir quantas matrículas entraram, consultar um aluno, ver o resumo financeiro, liberar um certificado. O EduPlataforma Mobile cobre essa lacuna ao levar as operações essenciais para o celular, com uma interface pensada para toque e uso com uma mão.

## Funcionalidades

| Módulo | Situação no app |
|---|---|
| Painel com métricas de cursos, pessoas, matrículas e receita | implementado |
| CRUD de categorias, com bloqueio de exclusão quando há cursos vinculados | implementado |
| CRUD de cursos, com seleção de categoria e professor e controle de publicação | implementado |
| CRUD de pessoas (administrador, professor, aluno), com proteção de vínculos | implementado |
| Módulos e aulas em hierarquia por curso | implementado |
| Matrículas, marcação de conclusão e emissão validada de certificado | implementado |
| Planos, assinaturas e registro de pagamentos | implementado |
| Busca e filtros nas listagens | implementado |
| Testes automatizados (unitários, componentes, telas e navegação) e lint | implementado |
| Persistência e integração com o backend | pendente (ver limitações) |

## Tecnologias e ferramentas utilizadas

**Aplicativo mobile:**
- React `19.2.3` e React Native `0.86.3`
- Expo SDK `57` (`~57.0.0`)
- React Navigation `6` — `@react-navigation/bottom-tabs` (abas) e `@react-navigation/native-stack` (pilhas)
- React Context API para gerenciamento de estado e feedback global
- JavaScript (sem bibliotecas de UI de terceiros: todos os componentes são próprios)

**Qualidade de código e testes automatizados (Etapa 8):**
- **Testes:** Jest `29`, `jest-expo` (`~57.0.5`) e React Native Testing Library (`@testing-library/react-native` `^14.1.1`)
- **Análise estática:** ESLint `9` com `eslint-config-expo` (`~57.0.2`), incluindo regras para React, React Hooks, imports e boas práticas de JavaScript

**Projeto web de origem, como referência:**
- React + Vite, React Router, Axios, JSON Server

## Estrutura do projeto

```text
EduPlataforma-Mobile/
├── .gitignore                        Proteção contra versionamento de segredos, chaves e artefatos
├── README.md                         Visão geral e instruções de uso
├── docs/
│   ├── etapa-02.md                   Protótipo de interface
│   ├── etapa-03.md                   Navegação, UX e acessibilidade
│   └── etapa-08.md                   Segurança, testes automatizados e qualidade de código
└── my-app/
    ├── App.js                        Ponto de entrada; monta os provedores e a navegação
    ├── app.json                      Configuração do projeto Expo
    ├── babel.config.js               Configuração do Babel (babel-preset-expo)
    ├── eslint.config.js              Configuração do ESLint 9 (Flat Config)
    ├── jest.config.js                Configuração do Jest e metas mínimas de cobertura (70%)
    ├── jest.setup.js                 Configuração compartilhada do ambiente de testes
    └── src/
        ├── theme/index.js            Tokens de cor, espaço, tipografia e alvo de toque
        ├── data/seed.js              Dados iniciais fictícios em memória
        ├── utils/
        │   ├── formatadores.js       Formatação segura de moeda (BRL) e datas ISO
        │   ├── validadores.js        Sanitização e validação pura de formulários e entidades
        │   └── regrasNegocio.js      Integridade referencial, ordenação e regras de domínio
        ├── context/
        │   ├── DadosContext.js       Estado em memória, CRUD protegido e consultas derivadas
        │   └── FeedbackContext.js    Avisos visuais e acessíveis de confirmação e erro
        ├── components/               8 módulos exportando 13 componentes/hooks reutilizáveis
        ├── navigation/index.js       Estrutura combinada de abas inferiores + pilhas nativas
        ├── screens/                  13 telas da aplicação
        └── __tests__/                7 suítes de testes automatizados (48 testes)
```

A separação de responsabilidades segue regras claras:
- `components/` não conhece regras do domínio e recebe dados e callbacks via props;
- `utils/` concentra validações, sanitização de entradas, formatadores seguros e regras puras de negócio;
- `context/` orquestra o estado da aplicação e garante integridade referencial antes de mutações;
- `screens/` compõe componentes visuais e conecta interações do usuário aos contextos e validadores;
- `theme/` centraliza todos os tokens visuais e de acessibilidade.

## Instalação e execução

Pré-requisitos: **Node.js 20+** (recomendado Node.js 20.19+ ou 22/24 LTS) e o aplicativo **Expo Go** no celular, ou um emulador Android/iOS configurado.

### 1. Instalar dependências

```bash
git clone https://github.com/FernaoFerreira/EduPlataforma-Mobile.git
cd EduPlataforma-Mobile/my-app
npm install
```

### 2. Executar a aplicação

```bash
npm start
# ou: npx expo start
```

Com o servidor de desenvolvimento em execução, escaneie o QR code com o Expo Go, ou pressione `a` (Android) / `i` (iOS) no terminal.

### 3. Executar os testes automatizados

```bash
npm test
```

### 4. Gerar o relatório de cobertura de testes

```bash
npm run test:coverage
```

O relatório detalhado é exibido no terminal (Statements, Branches, Functions e Lines) e salvo em `my-app/coverage/` (ignorado pelo Git). A configuração aplica piso automático de **70%** nas quatro métricas.

### 5. Executar a análise estática (ESLint)

```bash
npm run lint
```

Para aplicar correções automáticas quando disponíveis:

```bash
npm run lint:fix
```

## Resumo das medidas de segurança

- **Proteção contra vazamento de credenciais:** Não existem chaves privadas, senhas, tokens ou URLs sensíveis hardcoded no código-fonte. Os registros iniciais em `src/data/seed.js` usam exclusivamente dados fictícios e o domínio reservado `@exemplo.com`. O `.gitignore` bloqueia arquivos `.env` / `.env.*`, chaves de assinatura mobile (`*.keystore`, `*.jks`, `*.p12`, `*.p8`, `*.key`, `*.mobileprovision`) e arquivos de serviços (`google-services.json`, `GoogleService-Info.plist`). Como não há variáveis de ambiente necessárias na arquitetura atual em memória, não foi criado `.env.example` artificial.
- **Comunicação externa e autenticação:** A aplicação opera integralmente em memória nesta etapa, sem chamadas HTTP/HTTPS externas e sem camada de autenticação ou armazenamento de tokens (não há uso de `AsyncStorage` ou código-fonte para credenciais). Quando a integração com backend for introduzida, deverá utilizar exclusivamente `HTTPS` e `expo-secure-store` para eventuais tokens de sessão.
- **Validação, sanitização e integridade de dados:** Entradas textuais passam por remoção de caracteres de controle, `trim` e verificação de limites máximos em `src/utils/validadores.js`. O `DadosContext` e `src/utils/regrasNegocio.js` impedem estados inconsistentes: bloqueiam sobrescrita de `id` em edições, exigem matrícula concluída antes de emitir certificado, removem módulos/aulas/matrículas em cascata ao excluir um curso e impedem exclusão de categorias vinculadas a cursos ou de pessoas vinculadas a cursos, matrículas ou assinaturas.

## Limitações conhecidas

- **Sem persistência nem comunicação com backend.** O estado vive em memória em `src/context/DadosContext.js` e é reiniciado a cada execução do aplicativo.
- **Sem autenticação nem controle de permissões.** O app assume um usuário administrador já autenticado; o atributo `perfil` em Pessoas classifica os registros do domínio, sem restringir rotas.
- **Certificado sem exportação em arquivo.** A emissão valida a conclusão da matrícula e apresenta o certificado em tela, sem geração de PDF ou compartilhamento externo.
- **Build nativo não publicado.** Não há pacotes APK/AAB ou IPA gerados neste repositório.
- **Ícones textuais** nas abas, mantendo o projeto livre de dependências visuais extras.

## Documentação das etapas

- [`docs/etapa-02.md`](docs/etapa-02.md) — telas, componentes reutilizáveis, entrada de dados, adaptação a tamanhos de tela e decisões de interface
- [`docs/etapa-03.md`](docs/etapa-03.md) — estrutura de navegação, feedback visual, Lei de Fitts, acessibilidade e roteiros de teste
- [`docs/etapa-08.md`](docs/etapa-08.md) — segurança, testes automatizados, cobertura real, análise estática (ESLint) e organização de código
- [Documentação do Expo](https://docs.expo.dev/) · [React Navigation](https://reactnavigation.org/docs/getting-started)

## Autor

Fernão Queiroz Ferreira — Ciência da Computação, PUC Goiás.
