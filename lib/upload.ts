// Client-side: shrink photos before upload (phone photos are 3-8MB), then POST to /api/upload.
export async function resizeImage(file: Blob, max = 1000, quality = 0.85): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  if (scale === 1 && file.size < 400_000) return file;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise((ok) => canvas.toBlob((b) => ok(b ?? file), "image/jpeg", quality));
}

export async function uploadImage(file: Blob, folder = "items", max = 1000): Promise<string> {
  const form = new FormData();
  const small = await resizeImage(file, max);
  form.set("file", new File([small], "image.jpg", { type: small.type || "image/jpeg" }));
  form.set("folder", folder);
  const res = await fetch("/api/upload", { method: "POST", body: form });
  const data = (await res.json()) as { key?: string; error?: string };
  if (!res.ok || !data.key) throw new Error(data.error ?? "Tải ảnh thất bại");
  return data.key;
}
