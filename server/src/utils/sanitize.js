// Recursively strips MongoDB operator keys ($gt, $ne, etc.) and dotted keys to prevent NoSQL injection (NFR-02)
export function sanitizeNoSqlPayload(value) {
  if (Array.isArray(value)) {
    return value.map(sanitizeNoSqlPayload);
  }
  if (value && typeof value === 'object') {
    const clean = {};
    for (const [key, val] of Object.entries(value)) {
      if (key.startsWith('$') || key.includes('.')) {
        continue;
      }
      clean[key] = sanitizeNoSqlPayload(val);
    }
    return clean;
  }
  return value;
}
