export const maxProductImageBytes = 2 * 1024 * 1024;

export type Channel = "WHOLESALE" | "MARKETPLACE";
export type SalesStatus = "DRAFT" | "AWAITING_SHIPMENT" | "SHIPPED" | "CANCELLED";
export type PurchaseStatus = "DRAFT" | "ORDERED" | "RECEIVED" | "CANCELLED";
export type StockUnit = "CARTON" | "PACK";
export type StockKind = "OPENING" | "SHIPMENT" | "RECEIPT";

export interface Product {
  sku: string;
  name: string;
  name_en: string;
  brand: string | null;
  category: string;
  packaging: string;
  stock_unit: StockUnit;
  unit_price_minor: number;
  reorder_point: number;
  is_active: boolean;
  source_page: number | null;
  image_version: string | null;
  on_hand: number;
  on_order: number;
}

export interface Supplier { supplier_code: string; name: string }
export interface SaleItem {
  sku: string;
  product_name: string;
  stock_unit: StockUnit;
  quantity: number;
  unit_price_minor: number;
}
export interface SalesOrder {
  order_no: string;
  channel: Channel;
  marketplace: string | null;
  external_order_no: string | null;
  customer_name: string;
  ship_to: string | null;
  bill_to: string | null;
  placed_on: string;
  status: SalesStatus;
  cancellation_reason: string | null;
  items: SaleItem[];
}
export interface Invoice {
  invoice_no: string;
  sales_order_no: string;
  issued_on: string;
  status: "ISSUED" | "VOID";
  voided_on: string | null;
}
export interface PurchaseItem { sku: string; quantity: number }
export interface PurchaseOrder {
  order_no: string;
  supplier_code: string;
  created_on: string;
  expected_on: string | null;
  status: PurchaseStatus;
  items: PurchaseItem[];
}
export interface StockDocument {
  document_no: string;
  document_type: StockKind;
  posted_on: string;
  approved_by: string;
  sales_order_no: string | null;
  purchase_order_no: string | null;
  items: { sku: string; quantity_delta: number }[];
}
export interface Workspace {
  products: Product[];
  suppliers: Supplier[];
  sales: SalesOrder[];
  invoices: Invoice[];
  purchases: PurchaseOrder[];
  stock: StockDocument[];
}

export const saleStatusLabel: Record<SalesStatus, string> = {
  DRAFT: "Nháp",
  AWAITING_SHIPMENT: "Chờ xuất",
  SHIPPED: "Đã xuất",
  CANCELLED: "Đã hủy",
};
export const purchaseStatusLabel: Record<PurchaseStatus, string> = {
  DRAFT: "Nháp",
  ORDERED: "Đã đặt",
  RECEIVED: "Đã nhận",
  CANCELLED: "Đã hủy",
};
export const stockKindLabel: Record<StockKind, string> = {
  OPENING: "Tồn đầu",
  SHIPMENT: "Xuất kho",
  RECEIPT: "Nhập kho",
};
export const unitLabel: Record<StockUnit, string> = { CARTON: "thùng", PACK: "gói" };
export const channelLabel: Record<Channel, string> = { WHOLESALE: "Bán sỉ", MARKETPLACE: "Walmart Marketplace" };

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const date = new Intl.DateTimeFormat("vi-VN", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "UTC" });
export const money = (minor: number) => usd.format(minor / 100);
export const formatDate = (iso: string | null) => iso ? date.format(new Date(iso + "T00:00:00Z")) : "—";
export const saleTotal = (order: SalesOrder) => order.items.reduce((sum, item) => sum + item.quantity * item.unit_price_minor, 0);
export const isLow = (product: Product) => product.is_active && product.on_hand <= product.reorder_point;
