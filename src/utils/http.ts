export async function readJsonResponse<T = Record<string, unknown>>(
  res: Response,
  fallbackMessage: string
): Promise<T> {
  const raw = await res.text();
  const contentType = res.headers.get('content-type') || '';

  if (contentType.includes('application/json') || raw.trim().startsWith('{') || raw.trim().startsWith('[')) {
    try {
      return JSON.parse(raw) as T;
    } catch {
      // Fall through to structured error
    }
  }

  if (res.status === 413) {
    throw new Error('El archivo es demasiado grande para enviarlo al servidor. Prueba con una versión más ligera.');
  }
  if (!res.ok) {
    throw new Error(`${fallbackMessage} (código ${res.status}).`);
  }
  throw new Error(fallbackMessage);
}
