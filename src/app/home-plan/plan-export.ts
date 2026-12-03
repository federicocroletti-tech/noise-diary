/** Proprietà di stile copiate in linea: il file esportato non ha accesso ai fogli di stile dell'app. */
const INLINE_STYLE_PROPERTIES = [
  'display',
  'visibility',
  'opacity',
  'fill',
  'fill-opacity',
  'stroke',
  'stroke-opacity',
  'stroke-width',
  'stroke-dasharray',
  'stroke-linecap',
  'stroke-linejoin',
  'paint-order',
  'font-family',
  'font-size',
  'font-style',
  'font-weight',
  'text-anchor',
  'dominant-baseline',
] as const;

/**
 * Copia autonoma dell'SVG della piantina, con gli stili calcolati in linea e l'intero piano
 * visibile anche se a schermo è ingrandito.
 */
export function standalonePlanSvg(
  svg: SVGSVGElement,
  plan: { width: number; height: number },
  pixelWidth: number,
  pixelHeight: number,
): string {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  const source = [svg, ...Array.from(svg.querySelectorAll('*'))];
  const target = [clone, ...Array.from(clone.querySelectorAll('*'))];
  source.forEach((element, index) => {
    const copy = target[index];
    if (!copy) {
      return;
    }
    const computed = getComputedStyle(element);
    const style = INLINE_STYLE_PROPERTIES.map((property) => {
      const value = computed.getPropertyValue(property);
      return value ? `${property}:${value}` : '';
    })
      .filter(Boolean)
      .join(';');
    copy.setAttribute('style', style);
    copy.removeAttribute('class');
    copy.removeAttribute('tabindex');
  });
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('viewBox', `0 0 ${plan.width} ${plan.height}`);
  clone.setAttribute('width', String(pixelWidth));
  clone.setAttribute('height', String(pixelHeight));
  return new XMLSerializer().serializeToString(clone);
}

export async function rasterizeSvg(
  markup: string,
  width: number,
  height: number,
  type: 'image/png' | 'image/jpeg',
  background: string,
): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([markup], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Il browser non permette di creare l’immagine della piantina.');
    }
    context.fillStyle = background;
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (blob) =>
          blob ? resolve(blob) : reject(new Error('Impossibile creare l’immagine della piantina.')),
        type,
        0.92,
      ),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

const WIN_ANSI_EXTRA: Record<string, number> = {
  '€': 0x80,
  '‘': 0x91,
  '’': 0x92,
  '“': 0x93,
  '”': 0x94,
  '•': 0x95,
  '–': 0x96,
  '—': 0x97,
};

/** Testo PDF in WinAnsi (font standard Helvetica): i caratteri non rappresentabili diventano "?". */
function pdfText(text: string): string {
  let result = '';
  for (const char of text) {
    const code = char.codePointAt(0) ?? 63;
    const byte = WIN_ANSI_EXTRA[char] ?? (code < 0x80 || (code >= 0xa0 && code <= 0xff) ? code : 63);
    const escaped = String.fromCharCode(byte);
    result += escaped === '(' || escaped === ')' || escaped === '\\' ? `\\${escaped}` : escaped;
  }
  return result;
}

function latin1Bytes(text: string): Uint8Array {
  const bytes = new Uint8Array(text.length);
  for (let index = 0; index < text.length; index += 1) {
    bytes[index] = text.charCodeAt(index) & 0xff;
  }
  return bytes;
}

export interface PlanPdfOptions {
  title: string;
  subtitle?: string;
  /** Immagine JPEG della piantina. */
  jpeg: Uint8Array;
  imageWidth: number;
  imageHeight: number;
}

/** PDF A4 di una pagina con titolo e immagine della piantina, senza librerie esterne. */
export function buildPlanPdf(options: PlanPdfOptions): Blob {
  const landscape = options.imageWidth > options.imageHeight;
  const pageWidth = landscape ? 841.89 : 595.28;
  const pageHeight = landscape ? 595.28 : 841.89;
  const margin = 36;
  const header = options.subtitle ? 44 : 28;
  const scale = Math.min(
    (pageWidth - margin * 2) / options.imageWidth,
    (pageHeight - margin * 2 - header) / options.imageHeight,
  );
  const drawWidth = options.imageWidth * scale;
  const drawHeight = options.imageHeight * scale;
  const drawX = (pageWidth - drawWidth) / 2;
  const drawY = margin + (pageHeight - margin * 2 - header - drawHeight) / 2;
  const n = (value: number) => value.toFixed(2);

  const content = [
    'BT',
    '/F2 14 Tf',
    `${n(margin)} ${n(pageHeight - margin - 14)} Td`,
    `(${pdfText(options.title)}) Tj`,
    'ET',
    ...(options.subtitle
      ? [
          'BT',
          '/F1 9 Tf',
          `${n(margin)} ${n(pageHeight - margin - 32)} Td`,
          `(${pdfText(options.subtitle)}) Tj`,
          'ET',
        ]
      : []),
    'q',
    `${n(drawWidth)} 0 0 ${n(drawHeight)} ${n(drawX)} ${n(drawY)} cm`,
    '/Im1 Do',
    'Q',
  ].join('\n');

  const objects: (string | Uint8Array)[][] = [
    ['<< /Type /Catalog /Pages 2 0 R >>'],
    ['<< /Type /Pages /Kids [3 0 R] /Count 1 >>'],
    [
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(pageWidth)} ${n(pageHeight)}] ` +
        '/Resources << /Font << /F1 6 0 R /F2 7 0 R >> /XObject << /Im1 5 0 R >> >> ' +
        '/Contents 4 0 R >>',
    ],
    [`<< /Length ${content.length} >>\nstream\n${content}\nendstream`],
    [
      `<< /Type /XObject /Subtype /Image /Width ${options.imageWidth} ` +
        `/Height ${options.imageHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 ` +
        `/Filter /DCTDecode /Length ${options.jpeg.length} >>\nstream\n`,
      options.jpeg,
      '\nendstream',
    ],
    ['<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'],
    ['<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'],
  ];

  const chunks: Uint8Array[] = [];
  let offset = 0;
  const push = (part: string | Uint8Array) => {
    const bytes = typeof part === 'string' ? latin1Bytes(part) : part;
    chunks.push(bytes);
    offset += bytes.length;
  };

  push('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n');
  const offsets: number[] = [];
  objects.forEach((parts, index) => {
    offsets.push(offset);
    push(`${index + 1} 0 obj\n`);
    parts.forEach(push);
    push('\nendobj\n');
  });
  const xref = offset;
  push(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`);
  offsets.forEach((value) => push(`${String(value).padStart(10, '0')} 00000 n \n`));
  push(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(chunks as BlobPart[], { type: 'application/pdf' });
}

/** Nome file leggibile e senza caratteri problematici. */
export function planFileName(label: string, extension: 'png' | 'pdf', date = new Date()): string {
  const slug =
    label
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'piano';
  const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;
  return `piantina-${slug}-${day}.${extension}`;
}
