import type { Query } from "./db";
import type { Workspace } from "./model";

export async function readWorkspace(q: Query, schema: string): Promise<Workspace> {
  const [row] = await q<{ workspace: Workspace }>(`
    SELECT jsonb_build_object(
      'products', (SELECT coalesce(jsonb_agg(to_jsonb(p) || jsonb_build_object(
                   'on_hand', b.on_hand, 'on_order', b.on_order, 'image_version', i.version) ORDER BY p.sku), '[]')
                   FROM ${schema}.products p JOIN ${schema}.inventory_balances b USING (sku)
                   LEFT JOIN ${schema}.product_images i USING (sku)),
      'suppliers', (SELECT coalesce(jsonb_agg(to_jsonb(s) ORDER BY s.name), '[]') FROM ${schema}.suppliers s),
      'sales', (SELECT coalesce(jsonb_agg(to_jsonb(o) || jsonb_build_object('items', (
                  SELECT coalesce(jsonb_agg(to_jsonb(i) - 'order_no' - 'line_no' ORDER BY i.line_no), '[]')
                  FROM ${schema}.sales_order_items i WHERE i.order_no = o.order_no
                )) ORDER BY o.placed_on DESC, o.order_no DESC), '[]') FROM ${schema}.sales_orders o),
      'invoices', (SELECT coalesce(jsonb_agg(to_jsonb(i) ORDER BY i.issued_on DESC, i.invoice_no DESC), '[]') FROM ${schema}.invoices i),
      'purchases', (SELECT coalesce(jsonb_agg(to_jsonb(o) || jsonb_build_object('items', (
                  SELECT coalesce(jsonb_agg(to_jsonb(i) - 'order_no' ORDER BY i.sku), '[]')
                  FROM ${schema}.purchase_order_items i WHERE i.order_no = o.order_no
                )) ORDER BY o.created_on DESC, o.order_no DESC), '[]') FROM ${schema}.purchase_orders o),
      'stock', (SELECT coalesce(jsonb_agg(to_jsonb(d) || jsonb_build_object('items', (
                  SELECT coalesce(jsonb_agg(to_jsonb(i) - 'document_no' ORDER BY i.sku), '[]')
                  FROM ${schema}.stock_movements i WHERE i.document_no = d.document_no
                )) ORDER BY d.posted_on DESC, d.document_no DESC), '[]') FROM ${schema}.stock_documents d)
    ) AS workspace
  `);
  return row.workspace;
}
