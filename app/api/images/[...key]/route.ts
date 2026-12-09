import { isAuthed } from "@/lib/auth";
import { env } from "@/lib/db";

export async function GET(_: Request, ctx: RouteContext<"/api/images/[...key]">) {
  if (!(await isAuthed())) return new Response("Unauthorized", { status: 401 });
  const key = (await ctx.params).key.join("/");
  const obj = await env().BUCKET.get(key);
  if (!obj) return new Response("Not found", { status: 404 });
  return new Response(obj.body, {
    headers: {
      "content-type": obj.httpMetadata?.contentType ?? "image/jpeg",
      // Keys are unique per upload, so the browser can keep them forever.
      "cache-control": "private, max-age=31536000, immutable",
    },
  });
}
