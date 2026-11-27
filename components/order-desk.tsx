"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Boxes, CircleHelp, ClipboardList, LayoutDashboard, LoaderCircle, Package, PackagePlus, ReceiptText, ShoppingCart } from "lucide-react";
import type { Action, ActionResult } from "@/lib/actions";
import type { Workspace } from "@/lib/model";
import { Catalogue } from "./catalogue";
import { Dashboard } from "./dashboard";
import { UserGuide } from "./guide";
import { InvoiceDetail, PurchaseDetail, SaleDetail, StockDetail } from "./details";
import { ProductEditor, PurchaseEditor, QuoteEditor, SalesEditor } from "./editors";
import { InvoiceRegister, PurchaseRegister, SalesRegister, StockRegister } from "./registers";
import { Message, Modal } from "./ui";

const pages = [
  { id: "overview", label: "Dashboard", icon: LayoutDashboard },
  { id: "catalogue", label: "Danh mục", icon: Package },
  { id: "sales", label: "Đơn bán", icon: ShoppingCart },
  { id: "invoices", label: "Hóa đơn", icon: ReceiptText },
  { id: "stock", label: "Kho hàng", icon: Boxes },
  { id: "purchases", label: "Đơn nhập", icon: PackagePlus },
] as const;
type Page = typeof pages[number]["id"];
type Overlay = { type: "sales" | "invoices" | "purchases" | "stock"; id: string }
  | { type: "sales-edit" | "purchase-edit" | "product-edit" | "quote"; id?: string; sku?: string }
  | { type: "guide" };
type ResponseBody = { workspace?: Workspace; error?: string; result?: ActionResult };

export function OrderDesk() {
  const [page, setPage] = useState<Page>("overview");
  const [overlay, setOverlay] = useState<Overlay>();
  const [data, setData] = useState<Workspace>();
  const [loadError, setLoadError] = useState("");
  const [stockLow, setStockLow] = useState(false);
  const [notice, setNotice] = useState("");
  const requestIds = useRef(new Map<string, string>());
  const refresh = useCallback(async () => {
    setLoadError("");
    try {
      const response = await fetch("/api/odm", { cache: "no-store" });
      const body: ResponseBody = await response.json();
      if (!response.ok || !body.workspace) throw new Error(body.error ?? "Không tải được dữ liệu.");
      setData(body.workspace);
    } catch (issue) {
      setLoadError(issue instanceof Error ? issue.message : "Không tải được dữ liệu.");
    }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    const sync = () => {
      const section = window.location.hash.slice(1);
      const target = pages.find(item => item.id === section)?.id;
      if (target) setPage(target);
      if (!section) setPage("overview");
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(""), 3600);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  function go(target: Page, low = false) {
    setPage(target);
    setStockLow(low);
    setOverlay(undefined);
    if (window.location.hash !== "#" + target) window.location.hash = target;
    window.scrollTo(0, 0);
  }
  function show(type: "sales" | "invoices" | "purchases" | "stock", id: string) {
    setOverlay({ type, id });
  }
  const close = () => setOverlay(undefined);
  const onSale = (id: string) => show("sales", id);
  const onPurchase = (id: string) => show("purchases", id);
  const onInvoice = (id: string) => show("invoices", id);
  const onStock = (id: string) => show("stock", id);
  const newSale = () => setOverlay({ type: "sales-edit" });
  const newPurchase = (sku?: string) => setOverlay({ type: "purchase-edit", sku });
  const notices: Record<Action["type"], string> = {
    save_sale: "Đã lưu đơn bán", confirm_sale: "Đã phát hành hóa đơn", cancel_sale: "Đã hủy đơn bán",
    ship_sale: "Đã xuất hàng và ghi sổ kho", save_purchase: "Đã lưu đơn nhập", place_purchase: "Đã xác nhận đặt hàng",
    cancel_purchase: "Đã hủy đơn nhập", receive_purchase: "Đã nhận hàng và cập nhật tồn", save_product: "Đã lưu sản phẩm",
  };
  const commit = async (action: Action) => {
    const key = JSON.stringify(action);
    const id = requestIds.current.get(key) ?? crypto.randomUUID();
    requestIds.current.set(key, id);
    const response = await fetch("/api/odm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ request_id: id, action }),
    });
    const body: ResponseBody = await response.json();
    if (!response.ok || !body.workspace || !body.result) {
      if (response.status < 500) requestIds.current.delete(key);
      if (response.status === 403) await refresh();
      throw new Error(body.error ?? "Chưa thể lưu thay đổi.");
    }
    requestIds.current.delete(key);
    setData(body.workspace);
    setNotice(notices[action.type]);
    return body.result;
  };

  function getOverlay(): ReactNode {
    if (!overlay) return null;
    if (overlay.type === "guide") return <Modal title="Hướng dẫn sử dụng" caption="SDL Order Desk" close={close} wide>
      <UserGuide />
    </Modal>;
    if (!data) return null;
    switch (overlay.type) {
      case "sales": {
        const order = data.sales.find(item => item.order_no === overlay.id);
        return order && <Modal key={"sales" + order.order_no} title={order.order_no} caption="Đơn bán" close={close} wide>
          <SaleDetail order={order} data={data} commit={commit} openInvoice={onInvoice} openStock={onStock}
            onEdit={() => setOverlay({ type: "sales-edit", id: order.order_no })} />
        </Modal>;
      }
      case "invoices": {
        const invoice = data.invoices.find(item => item.invoice_no === overlay.id);
        const order = data.sales.find(item => item.order_no === invoice?.sales_order_no);
        return invoice && order && <Modal key={invoice.invoice_no} title={invoice.invoice_no} caption="Chứng từ bán hàng" close={close} wide>
          <InvoiceDetail invoice={invoice} order={order} openSale={() => onSale(order.order_no)} />
        </Modal>;
      }
      case "purchases": {
        const order = data.purchases.find(item => item.order_no === overlay.id);
        return order && <Modal key={order.order_no} title={order.order_no} caption="Đơn nhập" close={close} wide>
          <PurchaseDetail order={order} data={data} commit={commit} openStock={onStock}
            onEdit={() => setOverlay({ type: "purchase-edit", id: order.order_no })} />
        </Modal>;
      }
      case "stock": {
        const doc = data.stock.find(item => item.document_no === overlay.id);
        return doc && <Modal key={doc.document_no} title={doc.document_no} caption="Chứng từ kho" close={close} wide>
          <StockDetail doc={doc} data={data} openSource={doc.sales_order_no ? onSale : onPurchase} />
        </Modal>;
      }
      case "sales-edit":
        return <Modal key="sales-edit" title={overlay.id ? "Sửa " + overlay.id : "Tạo đơn bán"} close={close} wide>
          <SalesEditor data={data} order={data.sales.find(order => order.order_no === overlay.id)} commit={commit} done={onSale} close={close} />
        </Modal>;
      case "purchase-edit":
        return <Modal key="purchase-edit" title={overlay.id ? "Sửa " + overlay.id : "Tạo đơn nhập"} close={close} wide>
          <PurchaseEditor data={data} order={data.purchases.find(order => order.order_no === overlay.id)} sku={overlay.sku} commit={commit} done={onPurchase} close={close} />
        </Modal>;
      case "product-edit":
        return <Modal key="product-edit" title={overlay.id ? "Sản phẩm " + overlay.id : "Thêm sản phẩm"} close={close} wide>
          <ProductEditor product={data.products.find(product => product.sku === overlay.id)} commit={commit} done={close} close={close} />
        </Modal>;
      case "quote":
        return <Modal key="quote" title="Báo giá nhanh" close={close} wide><QuoteEditor products={data.products} sku={overlay.sku} /></Modal>;
    }
  }

  return <>
    <div className="shell">
      <aside className="sidebar">
        <button className="brand" aria-label="SDL Order Desk · Tổng quan" onClick={() => go("overview")}>
          <span className="brand-mark"><Boxes size={25} strokeWidth={1.8} /></span>
          <span><strong>SDL Order Desk</strong><small>Quản lý đơn hàng</small></span>
        </button>
        <nav aria-label="Menu chính">
          <span className="nav-group">VẬN HÀNH</span>
          {pages.map(({ id, label, icon: Icon }) => <button className={"nav-link" + (page === id ? " active" : "")}
            aria-current={page === id ? "page" : undefined} onClick={() => go(id)} key={id}><Icon size={19} /><span>{label}</span></button>)}
        </nav>
        <div className="sidebar-footer"><span className="warehouse-mark"><Package size={18} /></span>
          <div><strong>Tổng kho SDL</strong></div></div>
      </aside>
      <div className="work-area">
        <header className="topbar"><div className="crumb"><span>Vận hành</span><span className="crumb-divider">/</span>
          <strong>{pages.find(item => item.id === page)?.label}</strong></div>
          <div className="top-actions"><span className="uat-badge"><span className="dot" /> User Acceptance Test</span>
            <button className="button top-help" aria-label="Hướng dẫn sử dụng" disabled={!data} onClick={() => setOverlay({ type: "guide" })}><CircleHelp size={18} /><span>Hướng dẫn</span></button>
          </div></header>
        <main className="main-content">
          {!data ? <div className="panel app-loading">
            {loadError ? <><Message>{loadError}</Message><button className="button primary" onClick={() => void refresh()}>Thử lại</button></>
              : <span role="status"><LoaderCircle className="spin" size={21} /> Đang tải không gian UAT…</span>}
          </div> : <>
            {page === "overview" && <Dashboard data={data} onNewSale={newSale} onSale={onSale}
              onOpenSales={() => go("sales")} onOpenStock={() => go("stock", true)} onNewPurchase={newPurchase} />}
            {page === "catalogue" && <Catalogue products={data.products} onQuote={sku => setOverlay({ type: "quote", sku })}
              onEdit={id => setOverlay({ type: "product-edit", id })} />}
            {page === "sales" && <SalesRegister data={data} open={onSale} create={newSale} />}
            {page === "invoices" && <InvoiceRegister data={data} open={onInvoice} />}
            {page === "stock" && <StockRegister key={String(stockLow)} data={data} open={onStock} create={newPurchase} initialLow={stockLow} />}
            {page === "purchases" && <PurchaseRegister data={data} open={onPurchase} create={newPurchase} />}
          </>}
        </main>
      </div>
    </div>
    {getOverlay()}
    {notice && <div className="toast" role="status"><ClipboardList size={19} /> {notice}</div>}
  </>;
}
