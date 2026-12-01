export interface TextPart {
  text: string;
  href?: string;
}

const URL_PATTERN = /https?:\/\/[^\s<>"«»]+/g;
const TRAILING_PUNCTUATION = '.,;:!?\'"’';

function count(value: string, char: string): number {
  return value.split(char).length - 1;
}

/** La punteggiatura finale e una parentesi chiusa non bilanciata appartengono alla frase, non al link. */
function trimUrl(candidate: string): string {
  let url = candidate;
  for (;;) {
    const last = url.at(-1) ?? '';
    if (TRAILING_PUNCTUATION.includes(last)) {
      url = url.slice(0, -1);
    } else if (last === ')' && count(url, ')') > count(url, '(')) {
      url = url.slice(0, -1);
    } else {
      return url;
    }
  }
}

/** Divide un testo libero in parti semplici e link http(s) da mostrare come collegamenti. */
export function splitTextLinks(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let cursor = 0;
  for (const match of text.matchAll(URL_PATTERN)) {
    const url = trimUrl(match[0]);
    if (match.index > cursor) {
      parts.push({ text: text.slice(cursor, match.index) });
    }
    parts.push({ text: url, href: url });
    cursor = match.index + url.length;
  }
  if (cursor < text.length) {
    parts.push({ text: text.slice(cursor) });
  }
  return parts;
}
