// Matching a name written on an asset with a user of EagleView. Kept free of the database so it can be checked on
// its own.

const wordsOf = (value) =>
  String(value ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);

/** The name an asset shows for a user: his full name (the login name when he has none), in capitals. */
export const holderNameOf = (user) =>
  String((user && (user.fullName || user.username)) || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase();

/** True when two names are the same words, whatever the order, the capitals or the dots ("KUMAR, RAVI" = "Ravi Kumar"). */
export function sameName(one, other) {
  const first = wordsOf(one).sort();
  const second = wordsOf(other).sort();
  return first.length > 0 && first.length === second.length && first.every((word, index) => word === second[index]);
}

/**
 * The user a name written by hand belongs to: the one user whose name is exactly that name. Nobody when no user has
 * it, and nobody when two users share it - a guess would put an asset in the wrong person's name.
 */
export function userForName(name, users) {
  const found = (users || []).filter((user) => sameName(name, holderNameOf(user)));
  return found.length === 1 ? found[0] : null;
}
