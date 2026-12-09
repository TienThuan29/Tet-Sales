"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, lastAssistantMessageIsCompleteWithApprovalResponses, type FileUIPart } from "ai";
import { ChevronDownIcon, HistoryIcon, ImagePlusIcon, PlusIcon, SendIcon, SparklesIcon, SquareIcon, Trash2Icon, XIcon } from "lucide-react";
import { toast } from "sonner";
import { deleteChat, listChats, loadChat } from "@/lib/agent/chats";
import { EFFORTS, type AgentEffort, type AgentProvider } from "@/lib/agent/shared";
import type { AgentUIMessage } from "@/lib/agent/tools";
import { uploadImage } from "@/lib/upload";
import { cn } from "@/lib/utils";
import { ConfirmButton } from "@/components/confirm-button";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { MessageView, touchesData } from "./message-view";

const EFFORT_LABEL: Record<AgentEffort, string> = { low: "Nhanh", medium: "Vừa", high: "Kỹ" };
const SUGGESTIONS = [
  "Tuần này lời bao nhiêu?",
  "Khách nào còn nợ tiền?",
  "Lên giúp giỏ 300k tặng sếp",
  "Đơn nào giao hôm nay?",
];

const newId = () => crypto.randomUUID();

// Read by the transport when a request is sent (including automatic sends after an approval).
// One chat bubble per page, so a module-level value is enough.
const requestContext = { provider: "claude" as AgentProvider, effort: "medium" as AgentEffort, path: "/" };

/** localStorage-backed state. Only read on the client; the chat window is hidden until opened, so SSR markup does not depend on it. */
function useLocal<T extends string>(key: string, fallback: T) {
  const [value, setValue] = useState<T>(() =>
    typeof window === "undefined" ? fallback : ((localStorage.getItem(key) as T | null) ?? fallback),
  );
  return [value, (v: T) => (localStorage.setItem(key, v), setValue(v))] as const;
}

export function AgentChat() {
  const [open, setOpen] = useState(false);
  // Mounted on first open, then kept (hidden) so a running reply survives minimizing.
  // Not rendered on the server: the chat id comes from localStorage.
  const [started, setStarted] = useState(false);
  const [chatId, setChatId] = useLocal<string>("agent-chat-id", "");
  const [provider, setProvider] = useLocal<AgentProvider>("agent-provider", "claude");
  const [effort, setEffort] = useLocal<AgentEffort>("agent-effort", "medium");

  return (
    <>
      <Button
        size="icon"
        aria-label={open ? "Thu nhỏ trợ lý AI" : "Mở trợ lý AI"}
        aria-expanded={open}
        className="fixed right-4 bottom-4 z-50 size-14 rounded-full shadow-lg"
        onClick={() => {
          if (!chatId) setChatId(newId());
          setStarted(true);
          setOpen(!open);
        }}
      >
        {open ? <ChevronDownIcon className="size-6" /> : <SparklesIcon className="size-6" />}
      </Button>
      {started && chatId && (
        <ChatSession
          key={chatId}
          chatId={chatId}
          open={open}
          setOpen={setOpen}
          onSwitch={setChatId}
          provider={provider}
          setProvider={setProvider}
          effort={effort}
          setEffort={setEffort}
        />
      )}
    </>
  );
}

function ChatSession({
  chatId,
  open,
  setOpen,
  onSwitch,
  provider,
  setProvider,
  effort,
  setEffort,
}: {
  chatId: string;
  open: boolean;
  setOpen: (o: boolean) => void;
  onSwitch: (id: string) => void;
  provider: AgentProvider;
  setProvider: (p: AgentProvider) => void;
  effort: AgentEffort;
  setEffort: (e: AgentEffort) => void;
}) {
  const router = useRouter();
  const path = usePathname();
  useEffect(() => {
    Object.assign(requestContext, { provider, effort, path });
  }, [provider, effort, path]);

  const [transport] = useState(
    () =>
      new DefaultChatTransport<AgentUIMessage>({
        api: "/api/agent",
        // The server keeps the history; send only the newest message.
        prepareSendMessagesRequest: ({ id, messages }) => ({ body: { id, message: messages.at(-1), ...requestContext } }),
      }),
  );
  const { messages, setMessages, sendMessage, status, error, stop, clearError, regenerate, addToolApprovalResponse } =
    useChat<AgentUIMessage>({
      id: chatId,
      transport,
      sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
      onFinish: ({ message }) => {
        if (touchesData(message)) router.refresh();
      },
    });

  useEffect(() => {
    loadChat(chatId).then((r) => {
      if (r.ok && r.data.length) setMessages(r.data);
    });
  }, [chatId, setMessages]);

  const busy = status === "submitted" || status === "streaming";
  const bottom = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open) bottom.current?.scrollIntoView({ block: "end" });
  }, [messages, open, status]);

  const [input, setInput] = useState("");
  const [files, setFiles] = useState<FileUIPart[]>([]);
  const [uploading, setUploading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  function send(text = input) {
    if (busy || uploading || (!text.trim() && !files.length)) return;
    sendMessage({ text: text.trim() || "(xem ảnh)", files });
    setInput("");
    setFiles([]);
  }

  async function attach(list: File[]) {
    setUploading(true);
    try {
      const parts = await Promise.all(
        list.map(async (f) => ({
          type: "file" as const,
          mediaType: "image/jpeg",
          filename: f.name,
          url: `/api/images/${await uploadImage(f, "chat", 1600)}`,
        })),
      );
      setFiles((x) => [...x, ...parts]);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setUploading(false);
    }
  }

  return (
    // Floating, non-modal window above the bubble: the page behind stays visible and usable.
    <section
      role="dialog"
      aria-label="Trợ lý AI"
      onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
      className={cn(
        "fixed inset-x-2 bottom-20 z-50 flex h-[75svh] flex-col overflow-hidden rounded-xl border bg-background shadow-2xl",
        "sm:inset-x-auto sm:right-4 sm:h-[min(640px,calc(100svh-7rem))] sm:w-[400px]",
        "origin-bottom-right animate-in fade-in zoom-in-95 slide-in-from-bottom-2",
        !open && "hidden",
      )}
    >
      <header className="flex items-center gap-1 border-b p-3">
        <SparklesIcon className="size-4" />
        <h2 className="flex-1 truncate font-semibold">Trợ lý AI</h2>
        <History current={chatId} onSelect={onSwitch} />
        <Button variant="ghost" size="icon-sm" aria-label="Cuộc chat mới" title="Cuộc chat mới" onClick={() => onSwitch(newId())}>
          <PlusIcon />
        </Button>
        <Button variant="ghost" size="icon-sm" aria-label="Thu nhỏ" title="Thu nhỏ" onClick={() => setOpen(false)}>
          <XIcon />
        </Button>
      </header>

      <div className="flex-1 overflow-y-auto p-3">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-center text-sm text-muted-foreground">
            <SparklesIcon className="size-8" />
            <p>Hỏi số liệu, thêm/sửa đơn, lên giỏ quà, gửi ảnh bảng giá… Mọi thay đổi đều cần bạn xác nhận.</p>
            <div className="flex flex-wrap justify-center gap-2">
              {SUGGESTIONS.map((s) => (
                <Button key={s} variant="outline" size="xs" onClick={() => send(s)}>
                  {s}
                </Button>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {messages.map((m) => (
              <MessageView
                key={m.id}
                message={m}
                onApproval={(approvalId, approved) => addToolApprovalResponse({ id: approvalId, approved })}
              />
            ))}
            {status === "submitted" && (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Spinner /> Đang suy nghĩ…
              </p>
            )}
            {error && (
              <div className="rounded-md border border-destructive/50 p-3 text-sm text-destructive">
                {error.message || "Có lỗi xảy ra"}
                <Button
                  variant="outline"
                  size="xs"
                  className="ml-2"
                  onClick={() => {
                    clearError();
                    regenerate();
                  }}
                >
                  Thử lại
                </Button>
              </div>
            )}
          </div>
        )}
        <div ref={bottom} />
      </div>

      <div className="flex flex-col gap-2 border-t p-3">
        {(files.length > 0 || uploading) && (
          <div className="flex gap-2">
            {files.map((f) => (
              <div key={f.url} className="relative size-14 overflow-hidden rounded-md border">
                <img src={f.url} alt="" className="size-full object-cover" />
                <button
                  type="button"
                  aria-label="Bỏ ảnh"
                  className="absolute top-0.5 right-0.5 rounded-full bg-background/80 p-0.5"
                  onClick={() => setFiles((x) => x.filter((y) => y.url !== f.url))}
                >
                  <XIcon className="size-3" />
                </button>
              </div>
            ))}
            {uploading && (
              <div className="flex size-14 items-center justify-center rounded-md border">
                <Spinner />
              </div>
            )}
          </div>
        )}
        <div className="flex gap-2">
          <Select value={provider} onValueChange={(v) => setProvider(v as AgentProvider)}>
            <SelectTrigger size="sm" className="w-28" aria-label="Chọn AI">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="claude">Claude</SelectItem>
              <SelectItem value="gemini">Gemini</SelectItem>
            </SelectContent>
          </Select>
          <Select value={effort} onValueChange={(v) => setEffort(v as AgentEffort)}>
            <SelectTrigger size="sm" className="w-32" aria-label="Mức suy nghĩ">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {EFFORTS.map((e) => (
                <SelectItem key={e} value={e}>
                  Suy nghĩ: {EFFORT_LABEL[e]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-end gap-2">
          <Button
            variant="outline"
            size="icon"
            aria-label="Gửi ảnh"
            disabled={uploading}
            onClick={() => fileInput.current?.click()}
          >
            <ImagePlusIcon />
          </Button>
          <Textarea
            rows={1}
            value={input}
            placeholder="Nhập câu hỏi hoặc yêu cầu…"
            className="max-h-32 min-h-9 resize-none"
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send();
              }
            }}
          />
          {busy ? (
            <Button size="icon" variant="outline" aria-label="Dừng" onClick={() => stop()}>
              <SquareIcon />
            </Button>
          ) : (
            <Button size="icon" aria-label="Gửi" disabled={uploading || (!input.trim() && !files.length)} onClick={() => send()}>
              <SendIcon />
            </Button>
          )}
        </div>
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            const list = [...(e.target.files ?? [])];
            e.target.value = "";
            if (list.length) attach(list);
          }}
        />
      </div>
    </section>
  );
}

function History({ current, onSelect }: { current: string; onSelect: (id: string) => void }) {
  const [chats, setChats] = useState<{ id: string; title: string; updatedAt: Date }[] | null>(null);
  return (
    <DropdownMenu
      onOpenChange={(o) => {
        if (o) listChats().then((r) => setChats(r.ok ? r.data : []));
      }}
    >
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label="Lịch sử chat" title="Lịch sử chat">
          <HistoryIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuLabel>Cuộc chat gần đây</DropdownMenuLabel>
        {chats === null && (
          <DropdownMenuItem disabled>
            <Spinner /> Đang tải…
          </DropdownMenuItem>
        )}
        {chats?.length === 0 && <DropdownMenuItem disabled>Chưa có cuộc chat nào</DropdownMenuItem>}
        {chats?.map((c) => (
          <DropdownMenuItem key={c.id} onSelect={() => onSelect(c.id)} className={cn(c.id === current && "bg-accent")}>
            <div className="min-w-0">
              <div className="truncate">{c.title || "Cuộc chat"}</div>
              <div className="text-xs text-muted-foreground">{new Date(c.updatedAt).toLocaleString("vi-VN")}</div>
            </div>
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <ConfirmButton
          title="Xóa cuộc chat này?"
          description="Toàn bộ tin nhắn của cuộc chat sẽ bị xóa vĩnh viễn."
          onConfirm={() =>
            deleteChat(current).then(() => {
              toast.success("Đã xóa cuộc chat");
              onSelect(newId());
            })
          }
        >
          {/* preventDefault keeps the menu mounted so the confirm dialog can open */}
          <DropdownMenuItem variant="destructive" onSelect={(e) => e.preventDefault()}>
            <Trash2Icon /> Xóa cuộc chat này
          </DropdownMenuItem>
        </ConfirmButton>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
