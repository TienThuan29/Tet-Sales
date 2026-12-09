import { loadShoppingList } from "@/lib/data";
import { getSettings } from "@/lib/db";
import { vnd } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export default async function ShoppingPage() {
  const { baskets, rows, total } = await loadShoppingList(await getSettings());
  const byStore = Map.groupBy(rows, (r) => r.store);

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardDescription>Tiền cần mang đi chợ</CardDescription>
          <CardTitle className="text-2xl">{vnd(total)}</CardTitle>
          <div className="flex flex-wrap gap-1 pt-1">
            {baskets.map((b) => (
              <Badge key={b.id} variant="secondary">
                {b.name}: {b.qty} giỏ
              </Badge>
            ))}
          </div>
          <CardDescription>Tính từ các đơn ở trạng thái &quot;Đã cọc&quot;. Mua xong thì chuyển đơn sang &quot;Đã mua hàng&quot;.</CardDescription>
        </CardHeader>
      </Card>
      {[...byStore].map(([store, rows]) => (
        <Card key={store} className="gap-2">
          <CardHeader>
            <CardTitle>{store}</CardTitle>
            <CardDescription>{vnd(rows!.reduce((s, r) => s + r.qty * r.price, 0))}</CardDescription>
          </CardHeader>
          <CardContent className="px-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-6">Món</TableHead>
                  <TableHead className="text-right">SL</TableHead>
                  <TableHead className="pr-6 text-right">Thành tiền</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows!.map((r) => (
                  <TableRow key={r.name}>
                    <TableCell className="whitespace-normal pl-6">
                      {r.name}
                      <div className="text-xs text-muted-foreground">
                        {[r.spec, vnd(r.price)].filter(Boolean).join(" · ")}
                      </div>
                    </TableCell>
                    <TableCell className="text-right font-medium">{r.qty}</TableCell>
                    <TableCell className="pr-6 text-right">{vnd(r.qty * r.price)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableCell className="pl-6" colSpan={2}>
                    Cộng
                  </TableCell>
                  <TableCell className="pr-6 text-right">{vnd(rows!.reduce((s, r) => s + r.qty * r.price, 0))}</TableCell>
                </TableRow>
              </TableFooter>
            </Table>
          </CardContent>
        </Card>
      ))}
      {rows.length === 0 && <p className="text-sm text-muted-foreground">Chưa có đơn nào cần đi chợ.</p>}
    </div>
  );
}
