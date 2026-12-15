function payloadMessage(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null;
  for (const key of ['message', 'error']) {
    if (key in data) {
      const value = Reflect.get(data, key);
      if (typeof value === 'string' && value.trim()) return value.trim();
    }
  }
  return null;
}

export async function extractFunctionErrorMessage(error: unknown, data: unknown): Promise<string> {
  const message = payloadMessage(data);
  if (message) return message;

  if (error && typeof error === 'object' && 'context' in error) {
    const context = error.context;
    if (context instanceof Response) {
      const body = await context.clone().text();
      if (body.trim()) {
        try {
          const responseMessage = payloadMessage(JSON.parse(body));
          if (responseMessage) return responseMessage;
        } catch (parseError) {
          if (!(parseError instanceof SyntaxError)) throw parseError;
          return `La Edge Function devolvió una respuesta no válida (HTTP ${context.status}).`;
        }
      }
    } else if (typeof context === 'string' && context.trim()) {
      return context.trim();
    }
  }

  return payloadMessage(error) ?? 'La operación no pudo completarse en Supabase.';
}
