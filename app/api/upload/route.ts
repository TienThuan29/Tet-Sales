import { isAuthed } from "@/lib/auth";
import { env } from "@/lib/db";

/** POST multipart { file, folder } -> { key }. */
export async function POST(req: Request) {
  if (!(await isAuthed())) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File) || !file.type.startsWith("image/")) {
    return Response.json({ error: "Cần một file ảnh" }, { status: 400 });
  }
  if (file.size > 10 * 1024 * 1024) return Response.json({ error: "Ảnh tối đa 10MB" }, { status: 400 });
  const folder = String(form.get("folder") ?? "items").replace(/[^a-z-]/g, "") || "items";
  const ext = file.type.split("/")[1]?.replace("jpeg", "jpg") ?? "jpg";
  const key = `${folder}/${crypto.randomUUID()}.${ext}`;
  await env().BUCKET.put(key, await file.arrayBuffer(), { httpMetadata: { contentType: file.type } });
  return Response.json({ key });
}
