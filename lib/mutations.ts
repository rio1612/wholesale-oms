import { type Action, type ActionResult, BusinessError } from "./actions";
import type { Query } from "./db";
import { changeSale } from "./sales";
import { changePurchase } from "./purchases";
import { saveProductImage } from "./product-images";

async function apply(q: Query, schema: string, action: Action): Promise<ActionResult> {
  switch (action.type) {
    case "save_sale":
    case "confirm_sale":
    case "cancel_sale":
    case "ship_sale":
      return changeSale({ q, schema }, action);
    case "save_purchase":
    case "place_purchase":
    case "cancel_purchase":
    case "receive_purchase":
      return changePurchase({ q, schema }, action);
    case "save_product": {
      const details = [action.sku, action.name, action.name_en || action.name, action.brand || null,
        action.category, action.packaging, action.unit_price_minor, action.reorder_point, action.is_active];
      if (action.existing) {
        const changed = await q(`UPDATE ${schema}.products SET name=$2, name_en=$3, brand=$4, category=$5,
          packaging=$6, unit_price_minor=$7, reorder_point=$8, is_active=$9 WHERE sku=$1 RETURNING sku`, details);
        if (!changed.length) throw new BusinessError("Không tìm thấy SKU.", 404);
      } else {
        await q(`INSERT INTO ${schema}.products (sku,name,name_en,brand,category,packaging,unit_price_minor,
          reorder_point,is_active,stock_unit,price_source) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'DEMO')`,
        [...details, action.stock_unit]);
      }
      if (action.image_base64) await saveProductImage(q, schema, action.sku, action.image_base64);
      return { id: action.sku };
    }
  }
}

export async function runAction(q: Query, schema: string, requestId: string, action: Action) {
  const reservation = await q(`INSERT INTO ${schema}.action_requests (request_id) VALUES ($1)
    ON CONFLICT DO NOTHING RETURNING request_id`, [requestId]);
  if (!reservation.length) {
    const [row] = await q<{ result: ActionResult | string }>(`SELECT result FROM ${schema}.action_requests WHERE request_id=$1`, [requestId]);
    return typeof row.result === "string" ? JSON.parse(row.result) as ActionResult : row.result;
  }
  const result = await apply(q, schema, action);
  await q(`UPDATE ${schema}.action_requests SET result=$2::text::jsonb WHERE request_id=$1`, [requestId, JSON.stringify(result)]);
  return result;
}
