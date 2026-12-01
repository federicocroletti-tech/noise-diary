import { splitTextLinks } from './text-links';

describe('splitTextLinks', () => {
  it('keeps plain text as a single part', () => {
    expect(splitTextLinks('Nessun link qui.')).toEqual([{ text: 'Nessun link qui.' }]);
  });

  it('extracts http(s) links and leaves trailing punctuation in the sentence', () => {
    expect(splitTextLinks('Ascolta https://voca.ro/abc123 (clip). Vedi http://example.org/a.')).toEqual(
      [
        { text: 'Ascolta ' },
        { text: 'https://voca.ro/abc123', href: 'https://voca.ro/abc123' },
        { text: ' (clip). Vedi ' },
        { text: 'http://example.org/a', href: 'http://example.org/a' },
        { text: '.' },
      ],
    );
  });

  it('keeps balanced parentheses but drops an unbalanced closing one', () => {
    expect(splitTextLinks('(https://example.org/Rumore_(acustica))')).toEqual([
      { text: '(' },
      {
        text: 'https://example.org/Rumore_(acustica)',
        href: 'https://example.org/Rumore_(acustica)',
      },
      { text: ')' },
    ]);
  });

  it('does not turn other schemes into links', () => {
    expect(splitTextLinks('javascript:alert(1) ftp://example.org')).toEqual([
      { text: 'javascript:alert(1) ftp://example.org' },
    ]);
  });
});
