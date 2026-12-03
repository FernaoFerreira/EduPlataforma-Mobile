import AsyncStorage from '@react-native-async-storage/async-storage';
import { waitFor } from '@testing-library/react-native';
import { instalarServidorFalso } from './helpers/servidorFalso';
import { gravar, op } from '../services/repositorio';
import { lerFila } from '../services/fila';
import { definirOnline, obterEstado } from '../services/sincronizacao';
import { CHAVES_STORAGE, obterItem, setStorageBackend, getStorageBackend } from '../services/storage';

describe('repositorio — gravação local + fila', () => {
  it('constrói as operações remotas', () => {
    const registro = { id: 'cur-1', titulo: 'X' };
    expect(op.criar('cursos', registro)).toEqual({ metodo: 'POST', endpoint: 'cursos', registroId: 'cur-1', corpo: registro });
    expect(op.substituir('cursos', 'cur-1', registro)).toEqual({ metodo: 'PUT', endpoint: 'cursos', registroId: 'cur-1', corpo: registro });
    expect(op.alterar('cursos', 'cur-1', { ativo: true })).toEqual({ metodo: 'PATCH', endpoint: 'cursos', registroId: 'cur-1', corpo: { ativo: true } });
    expect(op.remover('cursos', 'cur-1')).toEqual({ metodo: 'DELETE', endpoint: 'cursos', registroId: 'cur-1', corpo: null });
  });

  it('grava a fila antes da coleção', async () => {
    // setItem do mock já é um jest.fn: lê as chamadas sem espioná-lo (mockRestore
    // apagaria a implementação do mock para os testes seguintes).
    const inicio = AsyncStorage.setItem.mock.calls.length;
    const cursos = [{ id: 'cur-1', titulo: 'X' }];

    await gravar({ cursos }, [op.criar('cursos', cursos[0])]);

    const chaves = AsyncStorage.setItem.mock.calls.slice(inicio).map(([chave]) => chave);
    expect(chaves.indexOf(CHAVES_STORAGE.FILA)).toBeGreaterThanOrEqual(0);
    expect(chaves.indexOf(CHAVES_STORAGE.FILA)).toBeLessThan(chaves.indexOf(CHAVES_STORAGE.CURSOS));
    expect(await obterItem(CHAVES_STORAGE.CURSOS)).toEqual(cursos);
    expect(await lerFila()).toHaveLength(1);
    expect(obterEstado().pendentes).toBe(1);
  });

  it('offline: não envia nada, só deixa pendente', async () => {
    const servidor = instalarServidorFalso({ cursos: [] });
    definirOnline(false);

    await gravar({ cursos: [{ id: 'cur-1' }] }, [op.criar('cursos', { id: 'cur-1' })]);
    await Promise.resolve();

    expect(servidor.requisicoes).toEqual([]);
    expect(await lerFila()).toHaveLength(1);
  });

  it('online: envia a fila logo após gravar', async () => {
    const servidor = instalarServidorFalso({ cursos: [] });
    definirOnline(true);

    await gravar({ cursos: [{ id: 'cur-1' }] }, [op.criar('cursos', { id: 'cur-1' })]);

    await waitFor(async () => expect(await lerFila()).toEqual([]));
    expect(servidor.escritas()).toEqual(['POST cursos']);
    expect(servidor.db.cursos).toEqual([{ id: 'cur-1' }]);
  });

  it('duas ações seguidas na mesma coleção: com a primeira escrita atrasada, prevalece a segunda', async () => {
    const original = getStorageBackend();
    let atrasouPrimeira = false;
    setStorageBackend({
      getItem: (chave) => original.getItem(chave),
      removeItem: (chave) => original.removeItem(chave),
      setItem: async (chave, valor) => {
        if (chave === CHAVES_STORAGE.CURSOS && !atrasouPrimeira) {
          atrasouPrimeira = true;
          await new Promise((resolver) => setTimeout(resolver, 30));
        }
        return original.setItem(chave, valor);
      },
    });

    try {
      const v1 = [{ id: 'cur-1', titulo: 'Primeira' }];
      const v2 = [{ id: 'cur-1', titulo: 'Segunda' }];
      await Promise.all([
        gravar({ cursos: v1 }, [op.substituir('cursos', 'cur-1', v1[0])]),
        gravar({ cursos: v2 }, [op.substituir('cursos', 'cur-1', v2[0])]),
      ]);

      expect(atrasouPrimeira).toBe(true);
      expect(await obterItem(CHAVES_STORAGE.CURSOS)).toEqual(v2);
      const fila = await lerFila();
      expect(fila).toHaveLength(1);
      expect(fila[0].corpo).toEqual(v2[0]);
    } finally {
      setStorageBackend(original);
    }
  });
});
