export const AUTH_COOKIE_OPTIONS = {
  path: "/",
  sameSite: "lax" as const,
  maxAge: 30 * 24 * 60 * 60,
  secure: process.env.NODE_ENV === "production",
};
