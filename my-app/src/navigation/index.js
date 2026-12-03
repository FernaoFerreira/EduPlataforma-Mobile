import React, { useMemo } from 'react';
import { Text, View } from 'react-native';
import { NavigationContainer, DefaultTheme, DarkTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';

import { espaco, alvo } from '../theme';
import { useEstilos, useTema } from '../theme/useTema';
import { BotaoConfiguracoes } from '../components/BotaoCabecalho';
import haptics from '../services/haptics';

import PainelScreen from '../screens/PainelScreen';
import CursosScreen from '../screens/CursosScreen';
import CursoFormScreen from '../screens/CursoFormScreen';
import CursoDetalheScreen from '../screens/CursoDetalheScreen';
import ModulosScreen from '../screens/ModulosScreen';
import CategoriasScreen from '../screens/CategoriasScreen';
import CategoriaFormScreen from '../screens/CategoriaFormScreen';
import UsuariosScreen from '../screens/UsuariosScreen';
import UsuarioFormScreen from '../screens/UsuarioFormScreen';
import MatriculasScreen from '../screens/MatriculasScreen';
import MatriculaFormScreen from '../screens/MatriculaFormScreen';
import CertificadoScreen from '../screens/CertificadoScreen';
import FinanceiroScreen from '../screens/FinanceiroScreen';
import ConfiguracoesScreen from '../screens/ConfiguracoesScreen';

/**
 * ESTRUTURA DE NAVEGAÇÃO
 *
 *  Abas (nível 1)            Pilhas (nível 2+)
 *  ─────────────────────────────────────────────────────────────────
 *  Painel        →  Painel
 *  Cursos        →  Cursos → Curso (detalhe) → Módulos e aulas
 *                          → Formulário de curso
 *                          → Categorias → Formulário de categoria
 *  Matrículas    →  Matrículas → Formulário de matrícula
 *                             → Certificado
 *  Pessoas       →  Usuários → Formulário de usuário
 *  Financeiro    →  Financeiro
 *
 *  Configurações (acima das abas, aberta pela engrenagem ⚙ no cabeçalho
 *  da tela inicial de cada aba; volta para onde o usuário estava)
 *
 * As abas dão acesso lateral às áreas (sempre a um toque, em qualquer ponto
 * do app); as pilhas dão a profundidade dentro de cada área e fornecem o
 * retorno — botão "voltar" no cabeçalho e gesto nativo de voltar, incluindo
 * o botão físico/gestual do Android.
 */

const Raiz = createNativeStackNavigator();
const Pilha = createNativeStackNavigator();
const Abas = createBottomTabNavigator();

/** Cabeçalho comum: título legível, botão de voltar rotulado, cores AA.
 *  Montado a partir do tema ativo, para acompanhar a troca claro/escuro. */
function useOpcoesPilha() {
  const { cores, tipografia } = useTema();
  return useMemo(() => ({
    headerStyle: { backgroundColor: cores.papel },
    headerTintColor: cores.primaria,
    headerTitleStyle: { ...tipografia.secao, fontSize: 18 },
    headerShadowVisible: true,
    headerBackTitle: 'Voltar',
    headerBackButtonDisplayMode: 'minimal',
    contentStyle: { backgroundColor: cores.fundo },
    // Anima a transição mostrando de onde a tela veio; respeitado pelo
    // sistema quando o usuário ativa "reduzir movimento".
    animation: 'slide_from_right',
  }), [cores, tipografia]);
}

/** Tela inicial de cada aba: mostra o atalho para Configurações. */
const comConfiguracoes = (titulo) => ({
  title: titulo,
  headerRight: () => <BotaoConfiguracoes />,
});

function PilhaPainel() {
  const opcoesPilha = useOpcoesPilha();
  return (
    <Pilha.Navigator screenOptions={opcoesPilha}>
      <Pilha.Screen name="Painel" component={PainelScreen} options={comConfiguracoes('Painel')} />
    </Pilha.Navigator>
  );
}

function PilhaCursos() {
  const opcoesPilha = useOpcoesPilha();
  // O cabeçalho de Cursos é montado pela própria tela (Categorias + ⚙).
  return (
    <Pilha.Navigator screenOptions={opcoesPilha}>
      <Pilha.Screen name="Cursos" component={CursosScreen} options={{ title: 'Cursos' }} />
      <Pilha.Screen name="CursoDetalhe" component={CursoDetalheScreen} options={{ title: 'Curso' }} />
      <Pilha.Screen name="CursoForm" component={CursoFormScreen}
        options={({ route }) => ({ title: route.params?.cursoId ? 'Editar curso' : 'Novo curso' })} />
      <Pilha.Screen name="Modulos" component={ModulosScreen} options={{ title: 'Módulos e aulas' }} />
      <Pilha.Screen name="Categorias" component={CategoriasScreen} options={{ title: 'Categorias' }} />
      <Pilha.Screen name="CategoriaForm" component={CategoriaFormScreen}
        options={({ route }) => ({ title: route.params?.categoriaId ? 'Editar categoria' : 'Nova categoria' })} />
    </Pilha.Navigator>
  );
}

function PilhaMatriculas() {
  const opcoesPilha = useOpcoesPilha();
  return (
    <Pilha.Navigator screenOptions={opcoesPilha}>
      <Pilha.Screen name="Matriculas" component={MatriculasScreen} options={comConfiguracoes('Matrículas')} />
      <Pilha.Screen name="MatriculaForm" component={MatriculaFormScreen} options={{ title: 'Nova matrícula' }} />
      <Pilha.Screen name="Certificado" component={CertificadoScreen}
        options={{ title: 'Certificado', presentation: 'modal' }} />
    </Pilha.Navigator>
  );
}

function PilhaPessoas() {
  const opcoesPilha = useOpcoesPilha();
  return (
    <Pilha.Navigator screenOptions={opcoesPilha}>
      <Pilha.Screen name="Usuarios" component={UsuariosScreen} options={comConfiguracoes('Pessoas')} />
      <Pilha.Screen name="UsuarioForm" component={UsuarioFormScreen}
        options={({ route }) => ({ title: route.params?.usuarioId ? 'Editar pessoa' : 'Nova pessoa' })} />
    </Pilha.Navigator>
  );
}

function PilhaFinanceiro() {
  const opcoesPilha = useOpcoesPilha();
  return (
    <Pilha.Navigator screenOptions={opcoesPilha}>
      <Pilha.Screen name="Financeiro" component={FinanceiroScreen} options={comConfiguracoes('Financeiro')} />
    </Pilha.Navigator>
  );
}

/** Ícone textual da aba. O rótulo sempre acompanha o ícone — ícone sozinho
 *  obriga o usuário a adivinhar o significado. */
function IconeAba({ simbolo, focada }) {
  const estilos = useEstilos(criarEstilos);
  return (
    <View style={estilos.icone}>
      <Text style={[estilos.iconeTexto, focada && estilos.iconeTextoFocado]}>{simbolo}</Text>
    </View>
  );
}

function AbasPrincipais() {
  const { cores } = useTema();
  const estilos = useEstilos(criarEstilos);
  return (
    <Abas.Navigator
      screenListeners={{ tabPress: () => haptics.selection() }}
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: cores.primaria,
        tabBarInactiveTintColor: cores.textoSecundario, // 6.9:1 — legível, não só "apagado"
        tabBarStyle: estilos.barraAbas,
        tabBarLabelStyle: estilos.rotuloAba,
        tabBarItemStyle: { minHeight: alvo.confortavel, paddingVertical: espaco.xs },
        tabBarIcon: ({ focused }) => (
          <IconeAba simbolo={simbolos[route.name]} focada={focused} />
        ),
        tabBarAccessibilityLabel: `${rotulos[route.name]}, aba`,
      })}
    >
      <Abas.Screen name="AbaPainel" component={PilhaPainel} options={{ title: 'Painel' }} />
      <Abas.Screen name="AbaCursos" component={PilhaCursos} options={{ title: 'Cursos' }} />
      <Abas.Screen name="AbaMatriculas" component={PilhaMatriculas} options={{ title: 'Matrículas' }} />
      <Abas.Screen name="AbaPessoas" component={PilhaPessoas} options={{ title: 'Pessoas' }} />
      <Abas.Screen name="AbaFinanceiro" component={PilhaFinanceiro} options={{ title: 'Financeiro' }} />
    </Abas.Navigator>
  );
}

export default function Navegacao() {
  const { cores, escuro } = useTema();
  const opcoesPilha = useOpcoesPilha();

  // Tema do React Navigation: fundo das transições, cartões e textos nativos.
  const temaNavegacao = useMemo(() => {
    const base = escuro ? DarkTheme : DefaultTheme;
    return {
      ...base,
      dark: escuro,
      colors: {
        ...base.colors,
        primary: cores.primaria,
        background: cores.fundo,
        card: cores.papel,
        text: cores.tinta,
        border: cores.borda,
        notification: cores.erro,
      },
    };
  }, [cores, escuro]);

  return (
    <NavigationContainer theme={temaNavegacao}>
      <Raiz.Navigator screenOptions={opcoesPilha}>
        <Raiz.Screen name="Principal" component={AbasPrincipais} options={{ headerShown: false }} />
        <Raiz.Screen name="Configuracoes" component={ConfiguracoesScreen} options={{ title: 'Configurações' }} />
      </Raiz.Navigator>
    </NavigationContainer>
  );
}

const simbolos = {
  AbaPainel: '▣',
  AbaCursos: '▤',
  AbaMatriculas: '✓',
  AbaPessoas: '☰',
  AbaFinanceiro: '$',
};

const rotulos = {
  AbaPainel: 'Painel',
  AbaCursos: 'Cursos',
  AbaMatriculas: 'Matrículas',
  AbaPessoas: 'Pessoas',
  AbaFinanceiro: 'Financeiro',
};

const criarEstilos = ({ cores }) => ({
  barraAbas: {
    backgroundColor: cores.papel,
    borderTopColor: cores.borda,
    borderTopWidth: 1,
    height: 68,
    paddingBottom: espaco.sm,
    paddingTop: espaco.xs,
  },
  rotuloAba: { fontSize: 12, fontWeight: '600' },
  icone: { alignItems: 'center', justifyContent: 'center' },
  iconeTexto: { fontSize: 18, color: cores.textoSecundario },
  iconeTextoFocado: { color: cores.primaria },
});
