export function sameOrigin(request: Request): boolean {
  const value = request.headers.get("origin");
  if (!value) return false;
  try {
    const origin = new URL(value);
    const host = request.headers.get("host");
    return (
      ["https:", "http:"].includes(origin.protocol) &&
      origin.host === (host ?? new URL(request.url).host)
    );
  } catch {
    return false;
  }
}
