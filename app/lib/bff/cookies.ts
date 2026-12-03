/** Session cookie names. Per app so apps on the same host (localhost) don't clash. */
export const COOKIE = {
  access: "yos_tm_at",
  refresh: "yos_tm_rt",
} as const;
