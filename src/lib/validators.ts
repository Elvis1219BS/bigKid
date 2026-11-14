export const isValidDni = (s: string) => /^\d{8}$/.test(s);
export const isValidRuc = (s: string) => /^(10|20)\d{9}$/.test(s);

/** Returns '+519XXXXXXXX' or null. */
export function normalizePeruPhone(input: string): string | null {
  let d = input.replace(/\D/g, '');
  if (d.length === 11 && d.startsWith('51')) d = d.slice(2);
  return /^9\d{8}$/.test(d) ? `+51${d}` : null;
}
