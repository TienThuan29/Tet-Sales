"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE, createToken } from "@/lib/auth";

export async function login(_: string | null, form: FormData) {
  const username = String(form.get("username") ?? "");
  const password = String(form.get("password") ?? "");
  if (username !== process.env.ADMIN_USERNAME || password !== process.env.ADMIN_PASSWORD) {
    return "Sai tên đăng nhập hoặc mật khẩu";
  }
  // Browsers cap cookie lifetime at 400 days; the token itself never expires.
  (await cookies()).set(COOKIE, await createToken(username), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 400 * 24 * 60 * 60,
  });
  redirect("/");
}

export async function logout() {
  (await cookies()).delete(COOKIE);
  redirect("/login");
}
