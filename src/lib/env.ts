/**
 * Reads an environment variable and normalises the kinds of accidental
 * formatting that survive a paste into a hosting dashboard: surrounding
 * whitespace, wrapping single/double quotes, and embedded line breaks.
 * Returns an empty string when the variable is unset or blank.
 */
export function envValue(name: string): string {
  const raw = process.env[name];
  if (typeof raw !== "string") return "";

  let value = raw.trim();
  if (!value) return "";

  let stripped = false;
  while (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1).trim();
    stripped = true;
  }
  if (stripped && !value) return "";

  if (/[\r\n]/.test(value)) value = value.replace(/[\r\n]+/g, "").trim();
  return value;
}
