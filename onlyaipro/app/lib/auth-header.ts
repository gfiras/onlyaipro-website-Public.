export function getBearerToken(header: string | null): string | null {
  const match = header?.trim().match(/^Bearer\s+(\S+)$/i);
  return match?.[1] ?? null;
}
