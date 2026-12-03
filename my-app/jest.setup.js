import mockSafeAreaContext from 'react-native-safe-area-context/jest/mock';
import mockAsyncStorage from '@react-native-async-storage/async-storage/jest/async-storage-mock';

jest.mock('react-native-safe-area-context', () => mockSafeAreaContext);
jest.mock('@react-native-async-storage/async-storage', () => mockAsyncStorage);

// Serviços com estado em memória (fila de sincronização) começam zerados em cada teste.
const { redefinirFila } = require('./src/services/fila');
const { redefinirSincronizacao } = require('./src/services/sincronizacao');

beforeEach(async () => {
  await mockAsyncStorage.clear();
  redefinirFila();
  redefinirSincronizacao();
  global.fetch = jest.fn(() => Promise.reject(new Error('Rede desativada no ambiente de testes')));
});
