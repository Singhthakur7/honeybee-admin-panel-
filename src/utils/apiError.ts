export function extractErrorMessage(data: any, status: number): string {
  if (typeof data?.error === 'string' && data.error.trim()) {
    return data.error.trim();
  }
  if (typeof data?.error?.message === 'string' && data.error.message.trim()) {
    const code = typeof data.error.code === 'string' && data.error.code.trim()
      ? `${data.error.code.trim()}: `
      : '';
    return `${code}${data.error.message.trim()}`;
  }
  if (typeof data?.message === 'string' && data.message.trim()) {
    return data.message.trim();
  }
  if (typeof data === 'string' && data.trim()) {
    return data.trim().slice(0, 180);
  }
  return `Server returned HTTP ${status}`;
}

export function toSafeErrorMessage(err: unknown, fallback = 'Unexpected error occurred.'): string {
  if (err instanceof Error && typeof err.message === 'string' && err.message.trim()) {
    return err.message.trim();
  }
  if (typeof err === 'string' && err.trim()) {
    return err.trim().slice(0, 180);
  }
  if (err && typeof err === 'object') {
    const maybe = err as Record<string, any>;
    if (typeof maybe.error === 'string' && maybe.error.trim()) return maybe.error.trim();
    if (typeof maybe.error?.message === 'string' && maybe.error.message.trim()) {
      const code = typeof maybe.error.code === 'string' && maybe.error.code.trim()
        ? `${maybe.error.code.trim()}: `
        : '';
      return `${code}${maybe.error.message.trim()}`;
    }
    if (typeof maybe.message === 'string' && maybe.message.trim()) return maybe.message.trim();
  }
  return fallback;
}
