import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export const COOKIE = "tn_session";

async function hmac(value: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(process.env.AUTH_SECRET ?? ""),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value));
  return Buffer.from(sig).toString("base64url");
}

/** Token = username.signature. No expiry: changing AUTH_SECRET or ADMIN_PASSWORD revokes it. */
export async function createToken(username: string) {
  return `${username}.${await hmac(`${username}:${process.env.ADMIN_PASSWORD}`)}`;
}

export async function isAuthed() {
  // Read the cookie first: it marks every protected route as dynamic, even when env vars are absent at build time.
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token || !process.env.AUTH_SECRET) return false;
  const username = token.slice(0, token.lastIndexOf("."));
  return username === process.env.ADMIN_USERNAME && token === (await createToken(username));
}

/** Call at the top of every server action / route handler / protected layout. */
export async function requireAuth() {
  if (!(await isAuthed())) redirect("/login");
}
