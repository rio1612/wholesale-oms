import { BusinessError } from "./actions";
import type { Query } from "./db";
import type { PurchaseItem, StockKind } from "./model";

export interface Operation { q: Query; schema: string }
export const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());

export function grouped(items: PurchaseItem[]) {
  const quantities = new Map<string, number>();
  for (const item of items) quantities.set(item.sku, (quantities.get(item.sku) ?? 0) + item.quantity);
  return Array.from(quantities, ([sku, quantity]) => ({ sku, quantity })).sort((a, b) => a.sku.localeCompare(b.sku));
}

export async function allocate({ q, schema }: Operation, prefix: "SO" | "PO") {
  const [row] = await q<{ number: string }>(`SELECT nextval('${schema}.document_numbers')::text AS number`);
  return prefix + "-" + row.number;
}

export async function lockProducts({ q, schema }: Operation, items: PurchaseItem[]) {
  // Identical SKU order for receiving and shipping to keep concurrent updates ordered.
  for (const item of items) {
    await q(`SELECT sku FROM ${schema}.products WHERE sku = $1 FOR UPDATE`, [item.sku]);
  }
}

export async function checkAvailable({ q, schema }: Operation, items: PurchaseItem[]) {
  const shortages: string[] = [];
  for (const item of items) {
    const [balance] = await q<{ on_hand: number }>(`SELECT on_hand::int FROM ${schema}.inventory_balances WHERE sku = $1`, [item.sku]);
    const available = balance?.on_hand ?? 0;
    if (available < item.quantity) shortages.push(`${item.sku} cần ${item.quantity}, còn ${available}`);
  }
  if (shortages.length) throw new BusinessError("Thiếu tồn kho. " + shortages.join(" · "));
}

export async function postStock(
  { q, schema }: Operation,
  document: { id: string; kind: StockKind; postedOn: string; approver: string; sales?: string; purchase?: string },
  items: PurchaseItem[],
) {
  await q(`INSERT INTO ${schema}.stock_documents
    (document_no, document_type, posted_on, approved_by, sales_order_no, purchase_order_no)
    VALUES ($1, $2, $3, $4, $5, $6)`,
  [document.id, document.kind, document.postedOn, document.approver, document.sales ?? null, document.purchase ?? null]);
  const multiplier = document.kind === "SHIPMENT" ? -1 : 1;
  for (const item of items) {
    await q(`INSERT INTO ${schema}.stock_movements (document_no, sku, quantity_delta) VALUES ($1, $2, $3)`,
      [document.id, item.sku, item.quantity * multiplier]);
  }
}
