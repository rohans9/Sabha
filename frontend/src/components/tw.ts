/** clsx-lite: join truthy strings. Keeps components free of a class-names dependency. */
export function twMerge(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}
