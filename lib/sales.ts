import { BusinessError, type Action } from "./actions";
import type { SalesStatus, StockUnit } from "./model";
import { allocate, checkAvailable, grouped, lockProducts, postStock, today, type Operation } from "./stock";

type SaleAction = Extract<Action, { type: "save_sale" | "confirm_sale" | "cancel_sale" | "ship_sale" }>;

async function lockSale({ q, schema }: Operation, orderNo: string) {
  const [order] = await q<{ status: SalesStatus; placed_on: string }>(
    `SELECT status, placed_on::text FROM ${schema}.sales_orders WHERE order_no = $1 FOR UPDATE`, [orderNo],
  );
  if (!order) throw new BusinessError("Không tìm thấy đơn bán.", 404);
  return order;
}

export async function changeSale(op: Operation, action: SaleAction) {
  const { q, schema } = op;
  if (action.type === "save_sale") {
    const marketplace = action.channel === "MARKETPLACE" ? "Walmart Marketplace" : null;
    const external = marketplace ? action.external_order_no?.trim() || null : null;
    if (marketplace && !external) throw new BusinessError("Nhập mã đơn Walmart.", 422);
    const id = action.order_no ?? await allocate(op, "SO");
    if (action.order_no && (await lockSale(op, id)).status !== "DRAFT") {
      throw new BusinessError("Chỉ có thể chỉnh sửa đơn nháp.");
    }
    if (marketplace) {
      const duplicate = await q(`SELECT order_no FROM ${schema}.sales_orders
        WHERE marketplace = $1 AND external_order_no = $2 AND order_no <> $3`, [marketplace, external, id]);
      if (duplicate.length) throw new BusinessError("Mã đơn Walmart đã được ghi nhận.");
    }
    const fields = [action.channel, marketplace, external, action.customer_name, action.ship_to || null, action.bill_to || null];
    if (action.order_no) {
      await q(`UPDATE ${schema}.sales_orders SET
        channel=$2, marketplace=$3, external_order_no=$4, customer_name=$5, ship_to=$6, bill_to=$7 WHERE order_no=$1`, [id, ...fields]);
      await q(`DELETE FROM ${schema}.sales_order_items WHERE order_no=$1`, [id]);
    } else {
      await q(`INSERT INTO ${schema}.sales_orders
        (order_no, channel, marketplace, external_order_no, customer_name, ship_to, bill_to, placed_on, status, currency)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'DRAFT','USD')`, [id, ...fields, today()]);
    }
    for (const [index, item] of action.items.entries()) {
      const [product] = await q<{ name: string; stock_unit: StockUnit }>(`SELECT name, stock_unit FROM ${schema}.products
        WHERE sku = $1 AND is_active`, [item.sku]);
      if (!product) throw new BusinessError(`Sản phẩm ${item.sku} chưa có hoặc đã ngừng bán.`, 422);
      await q(`INSERT INTO ${schema}.sales_order_items
        (order_no, line_no, sku, product_name, stock_unit, quantity, unit_price_minor)
        VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [id, index + 1, item.sku, product.name, product.stock_unit, item.quantity, item.unit_price_minor]);
    }
    return { id };
  }

  const id = action.order_no;
  const order = await lockSale(op, id);
  const postedOn = [today(), order.placed_on].sort()[1];
  if (action.type === "confirm_sale") {
    if (order.status === "CANCELLED") throw new BusinessError("Đơn đã hủy.");
    const invoiceNo = "INV-" + id.slice(3);
    if (order.status === "DRAFT") {
      const [check] = await q<{ valid: boolean }>(`SELECT count(*) > 0 AND bool_and(p.is_active) AS valid
        FROM ${schema}.sales_order_items i JOIN ${schema}.products p USING (sku) WHERE i.order_no = $1`, [id]);
      if (!check.valid) throw new BusinessError("Đơn cần ít nhất một dòng và sản phẩm đang hoạt động.", 422);
      await q(`INSERT INTO ${schema}.invoices (invoice_no, sales_order_no, issued_on, status)
        VALUES ($1,$2,$3,'ISSUED')`, [invoiceNo, id, postedOn]);
      await q(`UPDATE ${schema}.sales_orders SET status='AWAITING_SHIPMENT' WHERE order_no=$1`, [id]);
    }
    return { id, related: invoiceNo };
  }
  if (action.type === "cancel_sale") {
    if (order.status === "SHIPPED") throw new BusinessError("Đơn đã được xuất kho.");
    if (order.status !== "CANCELLED") {
      await q(`UPDATE ${schema}.sales_orders SET status='CANCELLED', cancellation_reason=$2 WHERE order_no=$1`, [id, action.reason]);
      await q(`UPDATE ${schema}.invoices SET status='VOID', voided_on=greatest(issued_on, $2::date)
        WHERE sales_order_no=$1`, [id, postedOn]);
    }
    return { id };
  }

  const documentNo = "OUT-" + id.slice(3);
  if (order.status === "SHIPPED") return { id, related: documentNo };
  if (order.status !== "AWAITING_SHIPMENT") throw new BusinessError("Đơn cần ở trạng thái Chờ xuất.");
  const items = grouped(await q<{ sku: string; quantity: number }>(
    `SELECT sku, quantity FROM ${schema}.sales_order_items WHERE order_no = $1`, [id],
  ));
  if (!items.length) throw new BusinessError("Đơn cần có dòng hàng.", 422);
  await lockProducts(op, items);
  await checkAvailable(op, items);
  await postStock(op, { id: documentNo, kind: "SHIPMENT", postedOn, approver: action.approved_by, sales: id }, items);
  await q(`UPDATE ${schema}.sales_orders SET status='SHIPPED' WHERE order_no=$1`, [id]);
  return { id, related: documentNo };
}
