"use client";

import { useState } from "react";
import { PlusIcon } from "lucide-react";
import type { Expense } from "@/db/schema";
import { fmtDate, today, vnd } from "@/lib/format";
import { FormDialog } from "@/components/form-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { deleteExpense, saveExpense } from "./actions";

export function ExpensesClient({ expenses, categories }: { expenses: Expense[]; categories: string[] }) {
  const [editing, setEditing] = useState<Partial<Expense> | null>(null);
  const total = expenses.reduce((s, e) => s + e.amount, 0);
  const byCat = Object.entries(
    expenses.reduce<Record<string, number>>((m, e) => ((m[e.category || "Khác"] = (m[e.category || "Khác"] ?? 0) + e.amount), m), {}),
  ).sort((a, b) => b[1] - a[1]);

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardDescription>Tổng chi phí phát sinh</CardDescription>
          <CardTitle className="text-2xl">{vnd(total)}</CardTitle>
          <div className="flex flex-wrap gap-1 pt-1">
            {byCat.map(([c, v]) => (
              <Badge key={c} variant="secondary">
                {c}: {vnd(v)}
              </Badge>
            ))}
          </div>
        </CardHeader>
      </Card>
      <div className="flex justify-end">
        <Button onClick={() => setEditing({ date: today() })}>
          <PlusIcon /> Thêm chi phí
        </Button>
      </div>
      <Card className="gap-0 divide-y py-0">
        {expenses.length === 0 && <p className="p-4 text-sm text-muted-foreground">Chưa có chi phí nào.</p>}
        {expenses.map((e) => (
          <button key={e.id} type="button" onClick={() => setEditing(e)} className="flex items-center gap-3 p-4 text-left hover:bg-muted/50">
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium">{e.name || "(Không tên)"}</div>
              <div className="text-xs text-muted-foreground">
                {[fmtDate(e.date), e.category, e.note].filter(Boolean).join(" · ")}
              </div>
            </div>
            <span className="font-semibold">{vnd(e.amount)}</span>
          </button>
        ))}
      </Card>
      {editing && (
        <FormDialog
          open
          onOpenChange={(o) => !o && setEditing(null)}
          title={editing.id ? "Sửa chi phí" : "Thêm chi phí"}
          action={saveExpense}
          onDelete={editing.id ? () => deleteExpense(editing.id!) : undefined}
        >
          <input type="hidden" name="id" value={editing.id ?? ""} />
          <Field>
            <FieldLabel htmlFor="name">Nội dung</FieldLabel>
            <Input id="name" name="name" placeholder="Mua giỏ mây, ruy băng…" defaultValue={editing.name ?? ""} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field>
              <FieldLabel htmlFor="amount">Số tiền (đ)</FieldLabel>
              <Input id="amount" name="amount" type="number" inputMode="numeric" min={0} step={1000} defaultValue={editing.amount ?? ""} />
            </Field>
            <Field>
              <FieldLabel htmlFor="date">Ngày</FieldLabel>
              <Input id="date" name="date" type="date" defaultValue={editing.date ?? ""} />
            </Field>
          </div>
          <Field>
            <FieldLabel htmlFor="category">Nhóm chi phí</FieldLabel>
            <Input id="category" name="category" list="expense-cats" defaultValue={editing.category ?? ""} />
            <datalist id="expense-cats">
              {categories.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </Field>
          <Field>
            <FieldLabel htmlFor="note">Ghi chú</FieldLabel>
            <Textarea id="note" name="note" rows={2} defaultValue={editing.note ?? ""} />
          </Field>
        </FormDialog>
      )}
    </div>
  );
}
