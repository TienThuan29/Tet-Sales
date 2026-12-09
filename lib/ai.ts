import "server-only";

// Plain REST calls instead of SDKs: keeps the Worker bundle small (free plan limit is 3 MiB).

export type Provider = "claude" | "gemini";

const GEMINI = "https://generativelanguage.googleapis.com/v1beta/models";

type GeminiPart = { text?: string; thought?: boolean; inlineData?: { mimeType: string; data: string } };
type GeminiResponse = { candidates?: { content?: { parts?: GeminiPart[] } }[]; error?: { message: string } };

async function gemini(model: string, body: unknown): Promise<GeminiPart[]> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("Chưa cấu hình GEMINI_API_KEY");
  const res = await fetch(`${GEMINI}/${model}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify(body),
  });
  const data = (await res.json()) as GeminiResponse;
  if (!res.ok) throw new Error(`Gemini: ${data.error?.message ?? res.statusText}`);
  return data.candidates?.[0]?.content?.parts ?? [];
}

async function claude(system: string, prompt: string): Promise<string> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error("Chưa cấu hình ANTHROPIC_API_KEY");
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({
      model: process.env.CLAUDE_MODEL || "claude-sonnet-5-5",
      max_tokens: 4096,
      system,
      messages: [{ role: "user", content: prompt }],
    }),
  });
  const data = (await res.json()) as { content?: { type: string; text?: string }[]; error?: { message: string } };
  if (!res.ok) throw new Error(`Claude: ${data.error?.message ?? res.statusText}`);
  return (data.content ?? []).filter((c) => c.type === "text").map((c) => c.text).join("");
}

export async function askText(provider: Provider, system: string, prompt: string, json = false) {
  if (provider === "claude") return claude(system, prompt);
  const parts = await gemini(process.env.GEMINI_TEXT_MODEL || "gemini-3.5-flash", {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: json ? { responseMimeType: "application/json" } : {},
  });
  return parts.filter((p) => p.text && !p.thought).map((p) => p.text).join("");
}

/** Tolerates ```json fences and prose around the object. */
export function parseJson<T>(text: string): T {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error("AI không trả về JSON hợp lệ");
  return JSON.parse(text.slice(start, end + 1)) as T;
}

export type InlineImage = { mimeType: string; data: string }; // base64

export async function generateImage(prompt: string, refs: InlineImage[]): Promise<InlineImage> {
  const parts = await gemini(process.env.GEMINI_IMAGE_MODEL || "gemini-3.1-flash-image-preview", {
    contents: [{ role: "user", parts: [{ text: prompt }, ...refs.map((inlineData) => ({ inlineData }))] }],
    generationConfig: { responseModalities: ["TEXT", "IMAGE"], imageConfig: { aspectRatio: "9:16" } },
  });
  const img = parts.find((p) => p.inlineData && !p.thought)?.inlineData;
  if (!img) throw new Error("Gemini không trả về ảnh, thử lại nhé");
  return img;
}
