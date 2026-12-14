export function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

// Returns slugify(base), suffixed with -2, -3, ... until isTaken reports it free.
export async function generateUniqueSlug(
  base: string,
  isTaken: (slug: string) => Promise<boolean>,
  fallback = 'item'
): Promise<string> {
  const normalized = slugify(base) || fallback;

  let candidate = normalized;
  let attempt = 1;
  while (await isTaken(candidate)) {
    attempt += 1;
    candidate = `${normalized}-${attempt}`;
  }

  return candidate;
}
