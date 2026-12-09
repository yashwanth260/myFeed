// Strip accidental surrounding quotes from environment variables (e.g. copied from .env files into Render UI)
for (const key of Object.keys(process.env)) {
  const val = process.env[key];
  if (typeof val === 'string' && val.length >= 2) {
    const trimmed = val.trim();
    if (
      (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'"))
    ) {
      process.env[key] = trimmed.slice(1, -1);
    }
  }
}
