"use client";

import { getToolName, isToolUIPart } from "ai";
import { CheckIcon, DatabaseIcon, TriangleAlertIcon, XIcon } from "lucide-react";
import { TOOL_LABELS, WRITE_TOOLS, type ToolName } from "@/lib/agent/shared";
import type { AgentUIMessage } from "@/lib/agent/tools";
import { imgUrl } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

type Part = AgentUIMessage["parts"][number];
type ToolPart = Extract<Part, { toolCallId: string }>;

const isWrite = (name: string) => WRITE_TOOLS.includes(name as ToolName);

/** True when the message finished a data-changing tool: the page behind the chat should refresh. */
export function touchesData(m: AgentUIMessage) {
  return m.parts.some((p) => isToolUIPart(p) && isWrite(getToolName(p)) && p.state === "output-available");
}

export function MessageView({
  message,
  onApproval,
}: {
  message: AgentUIMessage;
  onApproval: (approvalId: string, approved: boolean) => void;
}) {
  if (message.role === "user") {
    return (
      <div className="ml-10 flex flex-col items-end gap-1">
        {message.parts.map((p, i) =>
          p.type === "file" ? (
            <img key={i} src={p.url} alt="" className="max-h-40 rounded-lg border object-cover" />
          ) : p.type === "text" ? (
            <div key={i} className="rounded-2xl rounded-br-sm bg-primary px-3 py-2 text-sm whitespace-pre-wrap text-primary-foreground">
              {p.text}
            </div>
          ) : null,
        )}
      </div>
    );
  }
  return (
    <div className="mr-6 flex flex-col gap-2 text-sm">
      {message.parts.map((p, i) => {
        if (p.type === "text") return p.text.trim() ? <div key={i} className="whitespace-pre-wrap">{p.text}</div> : null;
        if (isToolUIPart(p)) return <ToolView key={p.toolCallId} part={p as ToolPart} onApproval={onApproval} />;
        return null;
      })}
    </div>
  );
}

function ToolView({ part, onApproval }: { part: ToolPart; onApproval: (id: string, approved: boolean) => void }) {
  const name = getToolName(part);
  const label = TOOL_LABELS[name as ToolName] ?? name;
  const input = (part.input ?? {}) as Record<string, unknown>;
  const output = "output" in part ? (part.output as Record<string, unknown>) : undefined;

  if (!isWrite(name)) {
    const running = part.state !== "output-available" && part.state !== "output-error";
    return (
      <details className="rounded-md border px-3 py-2 text-xs text-muted-foreground">
        <summary className="flex cursor-pointer items-center gap-2">
          {running ? <Spinner className="size-3" /> : <DatabaseIcon className="size-3" />} {label}
          {part.state === "output-error" && <span className="text-destructive">lỗi</span>}
        </summary>
        {typeof input.sql === "string" && <pre className="mt-2 overflow-x-auto whitespace-pre-wrap rounded bg-muted p-2 font-mono">{input.sql}</pre>}
        {part.state === "output-error" && <p className="mt-2 text-destructive">{part.errorText}</p>}
        {output && name === "query_database" ? (
          <ResultTable columns={output.columns as string[]} rows={output.rows as unknown[][]} truncated={!!output.truncated} />
        ) : output ? (
          <pre className="mt-2 max-h-48 overflow-auto rounded bg-muted p-2 font-mono">{JSON.stringify(output, null, 1)}</pre>
        ) : null}
      </details>
    );
  }

  const summary = String(input.summary ?? label);
  const details = Object.entries(input).filter(([k, v]) => k !== "summary" && v !== undefined);

  if (part.state === "approval-requested") {
    return (
      <div className="flex flex-col gap-2 rounded-lg border-2 border-primary/30 p-3">
        <div className="text-xs font-medium text-muted-foreground">{label} · cần xác nhận</div>
        <div className="font-medium">{summary}</div>
        {details.length > 0 && (
          <details className="text-xs text-muted-foreground">
            <summary className="cursor-pointer">Chi tiết</summary>
            <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5">
              {details.map(([k, v]) => (
                <div key={k} className="contents">
                  <dt>{k}</dt>
                  <dd className="break-all text-foreground">{typeof v === "object" ? JSON.stringify(v) : String(v)}</dd>
                </div>
              ))}
            </dl>
          </details>
        )}
        <div className="flex gap-2">
          <Button size="sm" variant="outline" className="flex-1" onClick={() => onApproval(part.approval.id, false)}>
            <XIcon /> Hủy
          </Button>
          <Button size="sm" className="flex-1" onClick={() => onApproval(part.approval.id, true)}>
            <CheckIcon /> Xác nhận
          </Button>
        </div>
      </div>
    );
  }

  const line = (icon: React.ReactNode, text: string, cls = "") => (
    <div className={`flex items-start gap-2 rounded-md bg-muted px-3 py-2 text-xs ${cls}`}>
      <span className="mt-0.5 shrink-0">{icon}</span>
      <span>{text}</span>
    </div>
  );
  switch (part.state) {
    case "input-streaming":
    case "input-available":
      return line(<Spinner className="size-3" />, `Đang chuẩn bị: ${label}…`);
    case "approval-responded":
      return part.approval.approved
        ? line(<Spinner className="size-3" />, `Đang thực hiện: ${summary}`)
        : line(<XIcon className="size-3" />, `Đã hủy: ${summary}`);
    case "output-denied":
      return line(<XIcon className="size-3" />, `Đã hủy: ${summary}`, "text-muted-foreground");
    case "output-error":
      return line(<TriangleAlertIcon className="size-3" />, `Lỗi khi ${summary}: ${part.errorText}`, "text-destructive");
    case "output-available":
      return (
        <div className="flex flex-col gap-2">
          {line(<CheckIcon className="size-3" />, `Đã xong: ${summary}`)}
          {typeof output?.imageKey === "string" && (
            <img src={imgUrl(output.imageKey)!} alt="" className="aspect-square w-full rounded-lg border object-cover" />
          )}
        </div>
      );
    default:
      return null;
  }
}

function ResultTable({ columns, rows, truncated }: { columns: string[]; rows: unknown[][]; truncated: boolean }) {
  if (!rows.length) return <p className="mt-2">Không có dòng nào.</p>;
  return (
    <div className="mt-2 max-h-64 overflow-auto rounded border">
      <table className="w-full text-left">
        <thead className="sticky top-0 bg-muted">
          <tr>
            {columns.map((c) => (
              <th key={c} className="px-2 py-1 font-medium whitespace-nowrap">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t">
              {r.map((v, j) => (
                <td key={j} className="px-2 py-1 whitespace-nowrap text-foreground">
                  {v === null ? "—" : String(v)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {truncated && <p className="px-2 py-1">… chỉ hiện 200 dòng đầu</p>}
    </div>
  );
}
