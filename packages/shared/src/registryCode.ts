/** Normalising of registry brand / model codes, where Cyrillic and Latin letters are mixed. */

/** Cyrillic letters that look like a Latin one: registry codes mix them (`ТАС-ПС` for `TAC-ПС`). */
const LOOKALIKE: Readonly<Record<string, string>> = {
  А: 'A',
  В: 'B',
  Е: 'E',
  К: 'K',
  М: 'M',
  Н: 'H',
  О: 'O',
  Р: 'P',
  С: 'C',
  Т: 'T',
  Х: 'X'
}

export const normalize = (text: string): string =>
  text
    .toUpperCase()
    .replace(/[А-ЯІ]/g, ch => LOOKALIKE[ch] ?? ch)
    .replace(/\s+/g, ' ')
    .trim()

/** Letters then digits at the start: the part of a code that names the base (`MNTGL10.190-02УК` -> `MNTGL10`). */
const HEAD = /^[A-ZА-ЯІ]+\d*/

export const headOf = (text: string): string | null => HEAD.exec(normalize(text))?.[0] ?? null
