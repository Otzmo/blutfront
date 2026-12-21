// Zeilenumbruch für Chinesisch: Phaser bricht nur an Leerzeichen um, chinesischer Text hat keine.
// Hier darf zwischen zwei Schriftzeichen umgebrochen werden, nie vor schließenden und nie nach öffnenden Satzzeichen.

const CJK = /[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef\u3000-\u303f]/;
/** Satzzeichen, die nie am Zeilenanfang stehen dürfen. */
const NO_START = /[，。、；：！？）】」』》〉”’·…—％,.;:!?)\]%]/;
/** Satzzeichen, die nie am Zeilenende stehen dürfen. */
const NO_END = /[（【「『《〈“‘([]/;

export function hasCjk(s: string): boolean {
  return CJK.test(s);
}

/**
 * Zerlegt eine Zeile in Stücke, zwischen denen umgebrochen werden darf. Lateinische Wörter bleiben mit dem
 * folgenden Leerzeichen zusammen, chinesische Zeichen sind einzeln, Satzzeichen hängen am Nachbarn.
 */
export function breakUnits(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  const chars = [...line];
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    const prev = chars[i - 1];
    const startsUnit =
      cur !== '' &&
      c !== ' ' &&
      !NO_START.test(c) &&
      !(prev !== undefined && NO_END.test(prev)) &&
      (CJK.test(c) || (prev !== undefined && (CJK.test(prev) || prev === ' ')));
    if (startsUnit) {
      out.push(cur);
      cur = '';
    }
    cur += c;
  }
  if (cur !== '') out.push(cur);
  return out;
}

/** Bricht Text mit chinesischen Zeichen auf die Breite um (Messung über `measure`). */
export function wrapCjk(text: string, width: number, measure: (s: string) => number): string {
  return text
    .split(/\r\n|\r|\n/)
    .map((line) => {
      const lines: string[] = [];
      let cur = '';
      for (const u of breakUnits(line)) {
        if (cur !== '' && measure((cur + u).trimEnd()) > width) {
          lines.push(cur.trimEnd());
          cur = u.trimStart();
        } else cur += u;
      }
      lines.push(cur.trimEnd());
      return lines.join('\n');
    })
    .join('\n');
}
