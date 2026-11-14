const ICONS: Record<string, string> = {
  carpinteria: 'hammer-screwdriver',
  cerrajeria: 'key-variant',
  gasfiteria: 'water-outline',
  electricidad: 'flash-outline',
  limpieza: 'broom',
  pintura: 'format-paint',
  jardineria: 'leaf',
};

export const categoryIcon = (name: string): string =>
  ICONS[name.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase()] ?? 'tools';
