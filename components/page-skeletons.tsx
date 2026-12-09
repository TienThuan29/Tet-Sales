import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

const n = (count: number) => Array.from({ length: count }, (_, i) => i);

function Toolbar() {
  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      <Skeleton className="h-9 sm:w-80" />
      <div className="flex gap-2">
        <Skeleton className="h-9 flex-1 sm:w-40" />
        <Skeleton className="h-9 w-28" />
      </div>
    </div>
  );
}

/** Search bar + a card of rows: items, orders, expenses, categories, shopping. */
export function ListSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Đang tải">
      <Toolbar />
      <Skeleton className="h-9 w-64" />
      <Card className="gap-0 divide-y py-0">
        {n(7).map((i) => (
          <div key={i} className="flex items-center gap-3 p-3">
            <Skeleton className="size-14 shrink-0" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-3 w-1/3" />
              <Skeleton className="h-4 w-24" />
            </div>
            <Skeleton className="h-5 w-9 rounded-full" />
          </div>
        ))}
      </Card>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Đang tải">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {n(8).map((i) => (
          <Card key={i} className="gap-2 px-4 py-4">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-6 w-28" />
            <Skeleton className="h-3 w-24" />
          </Card>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {n(3).map((i) => (
          <Card key={i} className="gap-4 px-6">
            <Skeleton className="h-5 w-36" />
            {n(5).map((j) => (
              <div key={j} className="flex items-center gap-3">
                <Skeleton className="h-5 w-24 rounded-full" />
                <Skeleton className="h-2 flex-1 rounded-full" />
                <Skeleton className="h-4 w-8" />
              </div>
            ))}
          </Card>
        ))}
      </div>
    </div>
  );
}

/** Templates: 9:16 cover cards. */
export function GridSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Đang tải">
      <Toolbar />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {n(8).map((i) => (
          <Card key={i} className="gap-0 overflow-hidden py-0">
            <Skeleton className="aspect-[9/16] rounded-none" />
            <div className="flex flex-col gap-2 p-3">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

/** Two-column form pages: template builder, settings. */
export function PanelsSkeleton() {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[1fr_340px]" aria-busy="true" aria-label="Đang tải">
      <Card className="gap-4 px-6">
        <Skeleton className="h-5 w-40" />
        {n(6).map((i) => (
          <div key={i} className="flex flex-col gap-2">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-9" />
          </div>
        ))}
      </Card>
      <Card className="gap-3 px-6">
        <Skeleton className="h-5 w-32" />
        {n(5).map((i) => (
          <div key={i} className="flex justify-between">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-4 w-16" />
          </div>
        ))}
      </Card>
    </div>
  );
}
