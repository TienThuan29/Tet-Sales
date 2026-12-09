import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogle } from "@ai-sdk/google";
import { createAgentUIStreamResponse, createIdGenerator, isStepCount, ToolLoopAgent, validateUIMessages } from "ai";
import { eq } from "drizzle-orm";
import { agentChats } from "@/db/schema";
import { EFFORTS, PROVIDERS, WRITE_TOOLS, type AgentEffort, type AgentProvider } from "@/lib/agent/shared";
import { buildInstructions } from "@/lib/agent/instructions";
import { agentTools, type AgentUIMessage } from "@/lib/agent/tools";
import { isAuthed } from "@/lib/auth";
import { env, getDb, getSettings } from "@/lib/db";

const HISTORY_WINDOW = 20; // messages sent to the model; the full history stays in D1
const MAX_STEPS = 8; // free plan: 50 D1 queries / 50 subrequests per request

type AgentSettings = ConstructorParameters<typeof ToolLoopAgent>[0];
type Body = { id: string; message: AgentUIMessage; provider: AgentProvider; effort: AgentEffort; path: string };

function model(provider: AgentProvider, effort: AgentEffort): Pick<AgentSettings, "model" | "providerOptions"> {
  if (provider === "gemini") {
    if (!process.env.GEMINI_API_KEY) throw new Error("Chưa cấu hình GEMINI_API_KEY");
    return {
      model: createGoogle({ apiKey: process.env.GEMINI_API_KEY })(process.env.GEMINI_TEXT_MODEL || "gemini-3.5-flash"),
      providerOptions: { google: { thinkingConfig: { thinkingLevel: effort } } },
    };
  }
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("Chưa cấu hình ANTHROPIC_API_KEY");
  return {
    model: createAnthropic({ apiKey: process.env.ANTHROPIC_API_KEY })(process.env.CLAUDE_MODEL || "claude-sonnet-5-5"),
    providerOptions: { anthropic: { effort } },
  };
}

/** Chat images are stored in R2 as /api/images/<key>; the model gets the bytes as a data URL. */
async function inlineImages(messages: AgentUIMessage[]) {
  const bucket = env().BUCKET;
  return Promise.all(
    messages.map(async (m) => ({
      ...m,
      parts: await Promise.all(
        m.parts.map(async (p) => {
          if (p.type !== "file" || !p.url.startsWith("/api/images/")) return p;
          const obj = await bucket.get(p.url.slice("/api/images/".length));
          if (!obj) return { type: "text" as const, text: "(ảnh đã bị xóa)" };
          return { ...p, url: `data:${p.mediaType};base64,${Buffer.from(await obj.arrayBuffer()).toString("base64")}` };
        }),
      ),
    })),
  );
}

export async function POST(req: Request) {
  if (!(await isAuthed())) return new Response("Unauthorized", { status: 401 });
  const { id, message, provider, effort, path } = (await req.json()) as Body;
  if (!/^[\w-]{8,64}$/.test(id) || !PROVIDERS.includes(provider) || !EFFORTS.includes(effort) || !message?.id) {
    return new Response("Yêu cầu không hợp lệ", { status: 400 });
  }

  let llm;
  try {
    llm = model(provider, effort);
  } catch (e) {
    return new Response((e as Error).message, { status: 400 });
  }

  const db = getDb();
  const [row, settings] = await Promise.all([db.query.agentChats.findFirst({ where: eq(agentChats.id, id) }), getSettings()]);
  const stored = (row?.messages ?? []) as AgentUIMessage[];
  // An approval response re-sends the last assistant message: replace it instead of appending.
  const continues = message.role === "assistant" && stored.at(-1)?.role === "assistant";
  const history = continues || stored.at(-1)?.id === message.id ? [...stored.slice(0, -1), message] : [...stored, message];
  let messages: AgentUIMessage[];
  try {
    messages = await validateUIMessages<AgentUIMessage>({ messages: history, tools: agentTools });
  } catch {
    // Stored history no longer matches the tool schemas: continue with just the new message.
    messages = await validateUIMessages<AgentUIMessage>({ messages: [message], tools: agentTools });
  }

  let window = messages.slice(-HISTORY_WINDOW);
  while (window.length > 1 && window[0].role !== "user") window = window.slice(1);

  const agent = new ToolLoopAgent({
    ...llm,
    instructions: buildInstructions(settings, path),
    tools: agentTools,
    toolApproval: Object.fromEntries(WRITE_TOOLS.map((n) => [n, "user-approval" as const])),
    experimental_toolApprovalSecret: `${process.env.AUTH_SECRET}:agent-approval`,
    stopWhen: isStepCount(MAX_STEPS),
  });

  return createAgentUIStreamResponse({
    agent,
    uiMessages: await inlineImages(window),
    originalMessages: messages,
    generateMessageId: createIdGenerator({ prefix: "msg", size: 16 }), // stable ids so approvals replace, not duplicate
    onEnd: async ({ messages: all }) => {
      const firstText = all.find((m) => m.role === "user")?.parts.find((p) => p.type === "text");
      const title = (firstText && "text" in firstText ? firstText.text : "Cuộc chat").slice(0, 80);
      await db
        .insert(agentChats)
        .values({ id, title, messages: all, updatedAt: new Date() })
        .onConflictDoUpdate({ target: agentChats.id, set: { messages: all, updatedAt: new Date() } });
    },
    onError: (e) => {
      console.error(e);
      return e instanceof Error ? e.message : "Có lỗi xảy ra";
    },
  });
}
