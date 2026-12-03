/** Turn an API error (axios error, DRF field errors, or a rejected thunk payload) into one readable sentence. */
export function apiErrorMessage(err: unknown, fallback = "Something went wrong. Please try again."): string {
  if (!err) return fallback;
  if (typeof err === "string") return err;
  const e = err as { response?: { data?: unknown }; message?: string };
  const data = (e.response?.data ?? err) as unknown;
  if (data && typeof data === "object" && !Array.isArray(data)) {
    const d = data as Record<string, unknown>;
    for (const key of ["message", "detail", "error", "non_field_errors"]) {
      const v = d[key];
      if (typeof v === "string") return v;
      if (Array.isArray(v) && typeof v[0] === "string") return v[0];
    }
    const [field, value] = Object.entries(d)[0] ?? [];
    if (field && value) {
      const text = Array.isArray(value) ? String(value[0]) : String(value);
      return `${field.replace(/_/g, " ")}: ${text}`;
    }
  }
  return e.message || fallback;
}
