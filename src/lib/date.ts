/**
 * The API serialises .NET `DateTime` values that may or may not carry a timezone suffix.
 * Values without one are UTC, so normalise them before parsing.
 */
export function parseApiDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const normalised = /(Z|[+-]\d{2}:?\d{2})$/i.test(value) ? value : `${value}Z`;
  const date = new Date(normalised);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function isExpired(expiration: string | null | undefined): boolean {
  const date = parseApiDate(expiration);
  return date !== null && date.getTime() <= Date.now();
}
