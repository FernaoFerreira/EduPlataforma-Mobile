/**
 * Utilitários de formatação segura de valores monetários e datas.
 *
 * Protegem a camada de apresentação contra valores nulos, indefinidos, NaN
 * e deslocamentos indevidos de fuso horário em datas no formato ISO YYYY-MM-DD.
 */

const PADRAO_DATA_ISO_CURTA = /^(\d{4})-(\d{2})-(\d{2})$/;

export function formatarMoeda(valor) {
  const numero = typeof valor === 'number' ? valor : Number(valor);
  if (!Number.isFinite(numero)) {
    return (0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }
  return numero.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function formatarData(valor) {
  if (!valor || typeof valor !== 'string') {
    return 'Data indisponível';
  }

  const texto = valor.trim();
  const correspondenciaIso = PADRAO_DATA_ISO_CURTA.exec(texto);

  if (correspondenciaIso) {
    const ano = Number(correspondenciaIso[1]);
    const mes = Number(correspondenciaIso[2]);
    const dia = Number(correspondenciaIso[3]);
    const dataLocal = new Date(ano, mes - 1, dia);

    if (
      dataLocal.getFullYear() !== ano ||
      dataLocal.getMonth() !== mes - 1 ||
      dataLocal.getDate() !== dia
    ) {
      return 'Data indisponível';
    }

    return dataLocal.toLocaleDateString('pt-BR');
  }

  const data = new Date(texto);
  if (Number.isNaN(data.getTime())) {
    return 'Data indisponível';
  }

  return data.toLocaleDateString('pt-BR');
}
