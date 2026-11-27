import { BusinessError, type Action } from "./actions";
import type { PurchaseItem, PurchaseStatus } from "./model";
import { allocate, grouped, lockProducts, postStock, today, type Operation } from "./stock";

type PurchaseAction = Extract<Action, { type: "save_purchase" | "place_purchase" | "cancel_purchase" | "receive_purchase" }>;

async function lockPurchase({ q, schema }: Operation, orderNo: string) {
  const [order] = await q<{ status: PurchaseStatus; created_on: string }>(
    `SELECT status, created_on::text FROM ${schema}.purchase_orders WHERE order_no=$1 FOR UPDATE`, [orderNo],
  );
  if (!order) throw new BusinessError("Không tìm thấy đơn nhập.", 404);
  return order;
}

export async function changePurchase(op: Operation, action: PurchaseAction) {
  const { q, schema } = op;
  if (action.type === "save_purchase") {
    const id = action.order_no ?? await allocate(op, "PO");
    const supplier = await q(`SELECT supplier_code FROM ${schema}.suppliers WHERE supplier_code=$1`, [action.supplier_code]);
    if (!supplier.length) throw new BusinessError("Chọn nhà cung cấp hợp lệ.", 422);
    if (action.order_no) {
      const order = await lockPurchase(op, id);
      if (order.status !== "DRAFT") throw new BusinessError("Chỉ có thể chỉnh sửa đơn nhập nháp.");
      if (action.expected_on && action.expected_on < order.created_on) throw new BusinessError("Ngày dự kiến cần từ ngày tạo đơn trở đi.", 422);
      await q(`UPDATE ${schema}.purchase_orders SET supplier_code=$2, expected_on=$3 WHERE order_no=$1`,
        [id, action.supplier_code, action.expected_on ?? null]);
      await q(`DELETE FROM ${schema}.purchase_order_items WHERE order_no=$1`, [id]);
    } else {
      const date = today();
      if (action.expected_on && action.expected_on < date) throw new BusinessError("Ngày dự kiến cần từ ngày tạo đơn trở đi.", 422);
      await q(`INSERT INTO ${schema}.purchase_orders (order_no, supplier_code, created_on, expected_on, status)
        VALUES ($1,$2,$3,$4,'DRAFT')`, [id, action.supplier_code, date, action.expected_on ?? null]);
    }
    for (const item of grouped(action.items)) {
      const exists = await q(`SELECT sku FROM ${schema}.products WHERE sku=$1 AND is_active`, [item.sku]);
      if (!exists.length) throw new BusinessError(`Sản phẩm ${item.sku} chưa có hoặc đã ngừng bán.`, 422);
      await q(`INSERT INTO ${schema}.purchase_order_items (order_no,sku,quantity) VALUES ($1,$2,$3)`, [id, item.sku, item.quantity]);
    }
    return { id };
  }

  const id = action.order_no;
  const order = await lockPurchase(op, id);
  if (action.type === "place_purchase") {
    if (order.status === "ORDERED" || order.status === "RECEIVED") return { id };
    if (order.status !== "DRAFT") throw new BusinessError("Đơn nhập đã hủy.");
    await q(`UPDATE ${schema}.purchase_orders SET status='ORDERED' WHERE order_no=$1`, [id]);
    return { id };
  }
  if (action.type === "cancel_purchase") {
    if (order.status === "RECEIVED") throw new BusinessError("Đơn đã được nhận vào kho.");
    await q(`UPDATE ${schema}.purchase_orders SET status='CANCELLED' WHERE order_no=$1`, [id]);
    return { id };
  }

  const documentNo = "IN-" + id.slice(3);
  if (order.status === "RECEIVED") return { id, related: documentNo };
  if (order.status !== "ORDERED") throw new BusinessError("Đơn nhập cần ở trạng thái Đã đặt.");
  const items = grouped(await q<PurchaseItem>(`SELECT sku, quantity FROM ${schema}.purchase_order_items WHERE order_no=$1`, [id]));
  const actual = new Map(grouped(action.items).map(item => [item.sku, item.quantity]));
  const mismatches = items.filter(item => actual.get(item.sku) !== item.quantity);
  if (mismatches.length || actual.size !== items.length) {
    const detail = mismatches.map(item => `${item.sku} đặt ${item.quantity}, nhận ${actual.get(item.sku) ?? 0}`).join(" · ");
    throw new BusinessError("Cần nhận đúng và đủ các dòng của đơn." + (detail ? " " + detail : ""), 422);
  }
  const postedOn = [today(), order.created_on].sort()[1];
  await lockProducts(op, items);
  await postStock(op, { id: documentNo, kind: "RECEIPT", postedOn, approver: action.approved_by, purchase: id }, items);
  await q(`UPDATE ${schema}.purchase_orders SET status='RECEIVED' WHERE order_no=$1`, [id]);
  return { id, related: documentNo };
}
