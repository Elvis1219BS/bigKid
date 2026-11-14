export const whatsappUrl = (e164: string, text?: string) =>
  `https://wa.me/${e164.replace(/\D/g, '')}` + (text ? `?text=${encodeURIComponent(text)}` : '');
