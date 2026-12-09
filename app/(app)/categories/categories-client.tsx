"use client";

import { useState } from "react";
import { ChevronRightIcon, PlusIcon } from "lucide-react";
import type { Category } from "@/db/schema";
import { FormDialog } from "@/components/form-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { deleteCategory, saveCategory } from "./actions";

export function CategoriesClient({ categories, counts }: { categories: Category[]; counts: Record<number, number> }) {
  const [editing, setEditing] = useState<Partial<Category> | null>(null);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <Button onClick={() => setEditing({})}>
          <PlusIcon /> Thêm nhóm
        </Button>
      </div>
      <Card className="gap-0 divide-y py-0">
        {categories.length === 0 && <p className="p-4 text-sm text-muted-foreground">Chưa có nhóm nào.</p>}
        {categories.map((c) => (
          <button key={c.id} type="button" onClick={() => setEditing(c)} className="flex items-center gap-3 p-4 text-left hover:bg-muted/50">
            <span className="flex-1 font-medium">{c.name || "(Chưa đặt tên)"}</span>
            <Badge variant="secondary">{counts[c.id] ?? 0} món</Badge>
            <ChevronRightIcon className="size-4 text-muted-foreground" />
          </button>
        ))}
      </Card>
      {editing && (
        <FormDialog
          open
          onOpenChange={(o) => !o && setEditing(null)}
          title={editing.id ? "Sửa nhóm" : "Thêm nhóm"}
          action={saveCategory}
          onDelete={editing.id ? () => deleteCategory(editing.id!) : undefined}
        >
          <input type="hidden" name="id" value={editing.id ?? ""} />
          <Field>
            <FieldLabel htmlFor="name">Tên nhóm</FieldLabel>
            <Input id="name" name="name" defaultValue={editing.name ?? ""} autoFocus />
          </Field>
          <Field>
            <FieldLabel htmlFor="sortOrder">Thứ tự</FieldLabel>
            <Input id="sortOrder" name="sortOrder" type="number" inputMode="numeric" defaultValue={editing.sortOrder ?? 0} />
            <FieldDescription>Xóa nhóm không xóa món, món sẽ thành &quot;không có nhóm&quot;.</FieldDescription>
          </Field>
        </FormDialog>
      )}
    </div>
  );
}
