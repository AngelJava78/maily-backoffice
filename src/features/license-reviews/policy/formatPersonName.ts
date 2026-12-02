/**
 * The full name of a person from the parts mailySoft-clinicas gives (first name and last names, any
 * of them may be missing): the ones that are there, in order and trimmed, joined by a space. `null`
 * when none is, and the screens say «Sin nombre registrado» (FR-004).
 */
export function formatPersonName(parts: readonly (string | null)[]): string | null {
  const present = parts.map((part) => part?.trim() ?? '').filter((part) => part !== '');
  return present.length === 0 ? null : present.join(' ');
}
