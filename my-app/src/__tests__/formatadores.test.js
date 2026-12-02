import { formatarMoeda, formatarData } from '../utils/formatadores';

describe('formatadores', () => {
  describe('formatarMoeda', () => {
    it('formata valores numéricos positivos e decimais em BRL', () => {
      const resultado = formatarMoeda(249.9);
      expect(resultado).toContain('R$');
      expect(resultado).toContain('249,90');
    });

    it('aceita strings numéricas válidas e zero', () => {
      expect(formatarMoeda('49.9')).toContain('49,90');
      expect(formatarMoeda(0)).toContain('0,00');
    });

    it('retorna R$ 0,00 com segurança para entradas inválidas', () => {
      expect(formatarMoeda(null)).toContain('0,00');
      expect(formatarMoeda(undefined)).toContain('0,00');
      expect(formatarMoeda('invalido')).toContain('0,00');
      expect(formatarMoeda(Number.NaN)).toContain('0,00');
      expect(formatarMoeda(Number.POSITIVE_INFINITY)).toContain('0,00');
    });
  });

  describe('formatarData', () => {
    it('formata datas ISO YYYY-MM-DD sem deslocar o dia por fuso horário', () => {
      expect(formatarData('2026-03-02')).toBe('02/03/2026');
      expect(formatarData('  2026-01-15  ')).toBe('15/01/2026');
    });

    it('formata timestamps ISO completos válidos', () => {
      const resultado = formatarData('2026-06-15T12:00:00.000Z');
      expect(resultado).toMatch(/\d{2}\/06\/2026/);
    });

    it('rejeita datas inexistentes no calendário ou entradas inválidas', () => {
      expect(formatarData('2026-02-31')).toBe('Data indisponível');
      expect(formatarData('2026-13-01')).toBe('Data indisponível');
      expect(formatarData('texto-qualquer')).toBe('Data indisponível');
      expect(formatarData('')).toBe('Data indisponível');
      expect(formatarData(null)).toBe('Data indisponível');
      expect(formatarData(12345)).toBe('Data indisponível');
    });
  });
});
