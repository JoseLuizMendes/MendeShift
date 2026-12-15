/**
 * Contraste do título com a imagem de fundo (plano 09-Plano-IA §4.3).
 * Regra geral, sem ajuste por imagem: mede a faixa do título e escolhe a cor
 * de texto com o melhor pior-caso de contraste (WCAG). Se nenhuma passa do
 * mínimo para texto grande, pede uma faixa de tom atrás do título.
 */

export const LIGHT: [number, number, number] = [0xf3, 0xf3, 0xf3];
export const DARK: [number, number, number] = [0x0b, 0x0c, 0x0f];
/** WCAG AA para texto grande. */
export const MIN_RATIO = 3;

export type Tone = { tom: "claro" | "escuro"; faixa: boolean };

const channel = (c: number) => {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};

/** Luminância relativa (WCAG 2.x). */
export const luminance = (r: number, g: number, b: number) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);

export const ratio = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

const percentile = (sorted: number[], p: number) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(p * (sorted.length - 1))))];

/** Decide o tom a partir das luminâncias dos pixels da faixa do título. */
export function decideTone(lums: number[]): Tone {
  if (!lums.length) return { tom: "claro", faixa: false };
  const sorted = [...lums].sort((a, b) => a - b);
  const lightL = luminance(...LIGHT);
  const darkL = luminance(...DARK);
  // Pior caso: texto claro perde para os trechos mais claros; texto escuro, para os mais escuros.
  const lightWorst = ratio(lightL, percentile(sorted, 0.9));
  const darkWorst = ratio(darkL, percentile(sorted, 0.1));
  if (Math.max(lightWorst, darkWorst) < MIN_RATIO) return { tom: "claro", faixa: true };
  return { tom: lightWorst >= darkWorst ? "claro" : "escuro", faixa: false };
}

/** Recorte da imagem que `object-fit: cover` mostra numa tela de w×h. */
export function coverCrop(iw: number, ih: number, w: number, h: number) {
  const scale = Math.max(w / iw, h / ih);
  const sw = w / scale, sh = h / scale;
  return { sx: (iw - sw) / 2, sy: (ih - sh) / 2, sw, sh };
}

/** Lê a faixa do título (centro da tela) de uma imagem já carregada. Só no navegador. */
export function measure(img: HTMLImageElement, w: number, h: number): Tone {
  const W = 64, H = Math.max(8, Math.round((64 * h) / w));
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return { tom: "claro", faixa: false };
  const { sx, sy, sw, sh } = coverCrop(img.naturalWidth, img.naturalHeight, w, h);
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, W, H);
  const y0 = Math.floor(H * 0.36), y1 = Math.ceil(H * 0.64);
  const x0 = Math.floor(W * 0.08), x1 = Math.ceil(W * 0.92);
  const { data } = ctx.getImageData(x0, y0, x1 - x0, y1 - y0);
  const lums: number[] = [];
  for (let i = 0; i < data.length; i += 4) lums.push(luminance(data[i], data[i + 1], data[i + 2]));
  return decideTone(lums);
}
