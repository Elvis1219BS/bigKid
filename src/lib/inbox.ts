// Accepts "150", "150.50", "150,50"; returns null for NaN / <= 0.
export function parseAmount(input: string): number | null {
  const t = input.trim().replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const n = Number(t);
  return n > 0 && n <= MAX_AMOUNT ? n : null;
}

export const MAX_AMOUNT = 100000;
// User-facing reason a monto was rejected (null when valid).
export const amountError = (input: string): string | null =>
  parseAmount(input) !== null ? null
    : Number(input.trim().replace(',', '.')) > MAX_AMOUNT ? `El monto máximo es S/ ${MAX_AMOUNT}` : 'Ingresa un monto válido mayor a 0';
