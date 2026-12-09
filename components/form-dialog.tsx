"use client";

import type { ReactNode } from "react";
import { Trash2Icon } from "lucide-react";
import { ConfirmButton } from "@/components/confirm-button";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import type { Result } from "@/lib/safe";
import { useRun } from "@/lib/use-run";

/** Create/edit dialog shared by every CRUD screen. */
export function FormDialog({
  open,
  onOpenChange,
  title,
  action,
  onDelete,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  action: (form: FormData) => Promise<Result<unknown>>;
  onDelete?: () => Promise<Result<unknown>>;
  children: ReactNode;
}) {
  const [pending, run] = useRun();
  const close = () => onOpenChange(false);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            run(() => action(form), { success: "Đã lưu", onOk: close });
          }}
        >
          <FieldGroup>{children}</FieldGroup>
          <DialogFooter className="mt-6 flex-row gap-2">
            {onDelete && (
              <ConfirmButton onConfirm={() => run(onDelete, { success: "Đã xóa", onOk: close })}>
                <Button type="button" variant="destructive" size="icon" aria-label="Xóa" className="mr-auto">
                  <Trash2Icon />
                </Button>
              </ConfirmButton>
            )}
            <Button type="button" variant="outline" onClick={close} className="ml-auto">
              Hủy
            </Button>
            <Button type="submit" disabled={pending}>
              {pending && <Spinner />} Lưu
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
