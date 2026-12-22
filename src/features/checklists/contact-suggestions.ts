// sprint-27-tasks.md A1 — emails offered while typing whom to share with.
// Only among people the user already shares a list with: anyone can sign
// up, so searching every account would show strangers' addresses.

export type Contact = { email: string; name: string | null };

/** Letters typed before anything is offered. */
export const SUGGEST_FROM = 3;
const SUGGESTIONS_MAX = 5;

/** Contacts whose email, or any word of the name, starts with `typed`. */
export function suggestContacts(
  contacts: readonly Contact[],
  typed: string,
): Contact[] {
  const query = typed.trim().toLowerCase();
  if (query.length < SUGGEST_FROM) return [];
  return contacts
    .filter(({ email, name }) => {
      const words = (name ?? "").toLowerCase().split(/\s+/u);
      return (
        email.toLowerCase().startsWith(query) ||
        [...words, words.join(" ")].some((word) => word.startsWith(query))
      );
    })
    .slice(0, SUGGESTIONS_MAX);
}
