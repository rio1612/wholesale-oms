import { z } from "zod";
import { maxProductImageBytes } from "./model";

const text = (limit: number) => z.string().trim().min(1).max(limit);
const optionalText = (limit: number) => z.string().trim().max(limit).optional();
const sku = z.string().trim().regex(/^[A-Z0-9_-]{1,36}$/);
const quantity = z.number().int().min(1).max(100_000);
const cents = z.number().int().min(0).max(10_000_000);
const orderNumber = z.string().max(36);
const purchaseItem = z.object({ sku, quantity });
const purchaseItems = z.array(purchaseItem).min(1).max(50);
const salesFields = {
  order_no: orderNumber.optional(),
  channel: z.enum(["WHOLESALE", "MARKETPLACE"]),
  external_order_no: optionalText(100),
  customer_name: text(120),
  ship_to: optionalText(250),
  bill_to: optionalText(250),
  items: z.array(purchaseItem.extend({ unit_price_minor: cents })).min(1).max(50),
};

export const actionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("save_sale"), ...salesFields }),
  z.object({ type: z.literal("confirm_sale"), order_no: orderNumber }),
  z.object({ type: z.literal("cancel_sale"), order_no: orderNumber, reason: text(200) }),
  z.object({ type: z.literal("ship_sale"), order_no: orderNumber, approved_by: text(80) }),
  z.object({
    type: z.literal("save_purchase"),
    order_no: orderNumber.optional(),
    supplier_code: text(36),
    expected_on: z.iso.date().optional(),
    items: purchaseItems,
  }),
  z.object({ type: z.literal("place_purchase"), order_no: orderNumber }),
  z.object({ type: z.literal("cancel_purchase"), order_no: orderNumber }),
  z.object({ type: z.literal("receive_purchase"), order_no: orderNumber, approved_by: text(80),
    items: z.array(purchaseItem.extend({ quantity: quantity.min(0) })).min(1).max(50),
  }),
  z.object({
    type: z.literal("save_product"),
    sku,
    existing: z.boolean(),
    name: text(160),
    name_en: optionalText(160),
    brand: optionalText(80),
    category: text(80),
    packaging: text(120),
    stock_unit: z.enum(["CARTON", "PACK"]),
    unit_price_minor: cents,
    reorder_point: z.number().int().min(0).max(100_000),
    is_active: z.boolean(),
    image_base64: z.string().min(1).max(Math.ceil(maxProductImageBytes / 3) * 4).optional(),
  }),
]);
export const requestSchema = z.object({ request_id: z.uuid(), action: actionSchema });
export type Action = z.infer<typeof actionSchema>;
export interface ActionResult { id: string; related?: string }

export class BusinessError extends Error {
  constructor(message: string, public readonly status = 409) { super(message); }
}
