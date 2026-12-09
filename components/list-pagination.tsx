"use client";

import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { pageList } from "@/lib/paging";

/** Client-side pager for an in-memory list. */
export function ListPagination({ page, pages, onChange }: { page: number; pages: number; onChange: (page: number) => void }) {
  if (pages <= 1) return null;
  const go = (p: number) => (e: React.MouseEvent) => {
    e.preventDefault();
    if (p < 1 || p > pages || p === page) return;
    onChange(p);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const off = (disabled: boolean) => (disabled ? { "aria-disabled": true, className: "pointer-events-none opacity-50" } : {});
  return (
    <Pagination>
      <PaginationContent>
        <PaginationItem>
          <PaginationPrevious href="#" text="Trước" aria-label="Trang trước" onClick={go(page - 1)} {...off(page === 1)} />
        </PaginationItem>
        {pageList(page, pages).map((p, i) => (
          <PaginationItem key={p ?? `gap${i}`}>
            {p === null ? (
              <PaginationEllipsis />
            ) : (
              <PaginationLink href="#" isActive={p === page} aria-label={`Trang ${p}`} onClick={go(p)}>
                {p}
              </PaginationLink>
            )}
          </PaginationItem>
        ))}
        <PaginationItem>
          <PaginationNext href="#" text="Sau" aria-label="Trang sau" onClick={go(page + 1)} {...off(page === pages)} />
        </PaginationItem>
      </PaginationContent>
    </Pagination>
  );
}
