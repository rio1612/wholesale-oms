import { useState } from "react";
import { ArrowLeft, ArrowRight, Edit3, FileText, PackageCheck, Printer, Truck } from "lucide-react";
import { formatDate, money, saleTotal, stockKindLabel, unitLabel, type Invoice, type PurchaseOrder,
  type SalesOrder, type StockDocument, type Workspace } from "@/lib/model";
import { Total, useOperation, type Commit } from "./form-shared";
import { ChannelBadge, Message, Status, StockBadge, Table } from "./ui";

function SaleLines({ order }: { order: SalesOrder }) {
  return <Table><thead><tr><th>Sản phẩm</th><th>Mã SKU</th><th className="numeric">Số lượng</th><th className="numeric">Đơn giá</th><th className="numeric">Thành tiền</th></tr></thead>
    <tbody>{order.items.map((item, index) => <tr key={index}><td><span className="cell-main">{item.product_name}</span></td><td className="code">{item.sku}</td>
      <td className="numeric">{item.quantity} {unitLabel[item.stock_unit]}</td><td className="numeric">{money(item.unit_price_minor)}</td>
      <td className="numeric amount">{money(item.quantity * item.unit_price_minor)}</td></tr>)}</tbody>
  </Table>;
}

function Facts({ facts }: { facts: [string, React.ReactNode][] }) {
  return <dl className="facts">{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}

export function SaleDetail({ order, data, commit, onEdit, openInvoice, openStock }: {
  order: SalesOrder; data: Workspace; commit: Commit; onEdit: () => void; openInvoice: (id: string) => void; openStock: (id: string) => void;
}) {
  const invoice = data.invoices.find(item => item.sales_order_no === order.order_no);
  const document = data.stock.find(item => item.sales_order_no === order.order_no);
  const [mode, setMode] = useState<"ship" | "cancel" | null>(null);
  const [approver, setApprover] = useState("Kelvin");
  const [reason, setReason] = useState("");
  const task = useOperation();
  return <>
    <Facts facts={[
      ["Khách hàng", order.customer_name], ["Kênh", <ChannelBadge key="channel" value={order.channel} />],
      ["Ngày đặt", formatDate(order.placed_on)], ["Trạng thái", <Status key="status" value={order.status} />],
      ...(order.external_order_no ? [["Mã đơn Walmart", order.external_order_no] as [string, string]] : []),
      ...(order.ship_to ? [["Địa chỉ giao hàng", order.ship_to] as [string, string]] : []),
      ...(order.bill_to ? [["Địa chỉ lập hóa đơn", order.bill_to] as [string, string]] : []),
    ]} />
    <div className="detail-table"><SaleLines order={order} /><Total value={saleTotal(order)} /></div>
    {(invoice || document) && <div className="record-links">
      {invoice && <button className="button secondary-button" onClick={() => openInvoice(invoice.invoice_no)}><FileText size={17} /> Xem hóa đơn {invoice.invoice_no}</button>}
      {document && <button className="button secondary-button" onClick={() => openStock(document.document_no)}><Truck size={17} /> Mở phiếu xuất {document.document_no}</button>}
    </div>}
    {order.cancellation_reason && <Message tone="info">Lý do hủy · {order.cancellation_reason}</Message>}
    {!mode && order.status === "DRAFT" && <Message tone="info">Xác nhận sẽ phát hành hóa đơn. Hàng được kiểm và ghi giảm tồn khi kho xác nhận xuất.</Message>}
    {mode ? <form className="action-form" onSubmit={event => {
      event.preventDefault();
      void task.submit(async () => {
        await commit(mode === "ship" ? { type: "ship_sale", order_no: order.order_no, approved_by: approver }
          : { type: "cancel_sale", order_no: order.order_no, reason });
        setMode(null);
      });
    }}>
      <h3>{mode === "ship" ? "Ghi phiếu xuất kho" : "Hủy đơn bán"}</h3>
      {mode === "ship" ? <label>Người duyệt<input required maxLength={80} value={approver} onChange={event => setApprover(event.target.value)} /></label>
        : <label>Lý do hủy<input value={reason} onChange={event => setReason(event.target.value)} required maxLength={200} /></label>}
      {task.error && <Message>{task.error}</Message>}
      <div className="dialog-actions"><button className="button secondary-button" type="button" onClick={() => setMode(null)}>Quay lại</button>
        <button className={mode === "ship" ? "button primary" : "button danger"} type="submit" disabled={task.busy}>{mode === "ship" ? "Xác nhận xuất" : "Xác nhận hủy"}</button></div>
    </form> : <>
      {task.error && <Message>{task.error}</Message>}
      {(order.status === "DRAFT" || order.status === "AWAITING_SHIPMENT") && <div className="dialog-actions">
        <button className="text-button danger-text" onClick={() => setMode("cancel")}>Hủy đơn</button>
        {order.status === "DRAFT" ? <>
          <button className="button secondary-button" onClick={onEdit}><Edit3 size={16} /> Sửa nháp</button>
          <button className="button primary" disabled={task.busy} onClick={() => void task.submit(async () => { await commit({ type: "confirm_sale", order_no: order.order_no }); })}>Xác nhận đơn <ArrowRight size={16} /></button>
        </> : <button className="button primary" onClick={() => setMode("ship")}><Truck size={17} /> Xuất hàng</button>}
      </div>}
    </>}
  </>;
}

export function InvoiceDetail({ invoice, order, openSale }: { invoice: Invoice; order: SalesOrder; openSale: () => void }) {
  return <>
    <article className="printable paper">
      <div className="paper-heading"><div><small>G-CHOICE BY LNS CORPORATION</small><h2>Hóa đơn bán hàng</h2><span className="code">{invoice.invoice_no}</span></div><Status value={invoice.status} /></div>
      <div className="paper-meta">
        <span>Ngày phát hành <strong>{formatDate(invoice.issued_on)}</strong></span>
        <span>Đơn bán <strong>{order.order_no}</strong></span>
        {order.external_order_no && <span>Mã đơn Walmart <strong>{order.external_order_no}</strong></span>}
        <span>Khách hàng <strong>{order.customer_name}</strong></span>
        {order.ship_to && <span>Giao đến <strong>{order.ship_to}</strong></span>}
        {order.bill_to && <span>Lập hóa đơn cho <strong>{order.bill_to}</strong></span>}
      </div>
      <SaleLines order={order} /><Total value={saleTotal(order)} />
      {invoice.voided_on && <p className="secondary">Đã hủy ngày {formatDate(invoice.voided_on)}</p>}
    </article>
    <div className="dialog-actions"><button className="button secondary-button" onClick={openSale}><ArrowLeft size={17} /> Về đơn bán</button>
      <button className="button primary" onClick={() => window.print()}><Printer size={17} /> In hóa đơn</button></div>
  </>;
}

export function PurchaseDetail({ order, data, commit, onEdit, openStock }: {
  order: PurchaseOrder; data: Workspace; commit: Commit; onEdit: () => void; openStock: (id: string) => void;
}) {
  const supplier = data.suppliers.find(item => item.supplier_code === order.supplier_code);
  const document = data.stock.find(item => item.purchase_order_no === order.order_no);
  const [mode, setMode] = useState<"receive" | "cancel" | null>(null);
  const [approver, setApprover] = useState("Kelvin");
  const [actual, setActual] = useState(order.items.map(item => item.quantity));
  const task = useOperation();
  return <>
    <Facts facts={[["Nhà cung cấp", supplier?.name], ["Trạng thái", <Status key="status" value={order.status} />],
      ["Ngày tạo", formatDate(order.created_on)], ["Dự kiến nhận", formatDate(order.expected_on)]]} />
    <div className="detail-table"><Table><thead><tr><th>Sản phẩm</th><th>Đơn vị</th><th className="numeric">Số lượng đặt</th></tr></thead>
      <tbody>{order.items.map(item => {
        const product = data.products.find(product => product.sku === item.sku);
        return <tr key={item.sku}><td><span className="cell-main">{product?.name ?? item.sku}</span><span className="cell-sub">{item.sku}</span></td>
          <td>{product && unitLabel[product.stock_unit]}</td><td className="numeric amount">{item.quantity}</td></tr>;
      })}</tbody></Table></div>
    {document && <div className="record-links"><button className="button secondary-button" onClick={() => openStock(document.document_no)}><PackageCheck size={18} /> Mở phiếu nhập {document.document_no}</button></div>}
    {mode ? <form className="action-form" onSubmit={event => {
      event.preventDefault();
      void task.submit(async () => {
        await commit(mode === "receive" ? { type: "receive_purchase", order_no: order.order_no, approved_by: approver,
          items: order.items.map((item, index) => ({ sku: item.sku, quantity: actual[index] })) }
          : { type: "cancel_purchase", order_no: order.order_no });
        setMode(null);
      });
    }}>
      <h3>{mode === "receive" ? "Xác nhận số lượng thực nhận" : "Hủy đơn nhập"}</h3>
      {mode === "receive" ? <div className="form-grid">
        {order.items.map((item, index) => <label key={item.sku}>{item.sku} · Thực nhận<input aria-label={"Thực nhận " + item.sku}
          required type="number" min="0" max="100000" value={actual[index]}
          onChange={event => setActual(actual.map((quantity, current) => current === index ? Number(event.target.value) : quantity))} /></label>)}
        <label className="span-two">Người duyệt<input required maxLength={80} value={approver} onChange={event => setApprover(event.target.value)} /></label>
      </div> : <p className="secondary">Đơn hủy sẽ rời khỏi danh sách hàng đang chờ nhập.</p>}
      {task.error && <Message>{task.error}</Message>}
      <div className="dialog-actions"><button className="button secondary-button" type="button" onClick={() => setMode(null)}>Quay lại</button>
        <button className={mode === "receive" ? "button primary" : "button danger"} type="submit" disabled={task.busy}>{mode === "receive" ? "Xác nhận thực nhận" : "Xác nhận hủy"}</button></div>
    </form> : <>
      {task.error && <Message>{task.error}</Message>}
      {order.status === "ORDERED" && <Message tone="info">Tồn thực tế sẽ tăng sau khi xác nhận nhận đủ các dòng hàng.</Message>}
      {(order.status === "DRAFT" || order.status === "ORDERED") && <div className="dialog-actions">
        <button className="text-button danger-text" onClick={() => setMode("cancel")}>Hủy đơn nhập</button>
        {order.status === "DRAFT" ? <><button className="button secondary-button" onClick={onEdit}><Edit3 size={16} /> Sửa nháp</button>
          <button className="button primary" disabled={task.busy} onClick={() => void task.submit(async () => { await commit({ type: "place_purchase", order_no: order.order_no }); })}>Xác nhận đặt hàng</button></>
          : <button className="button primary" onClick={() => setMode("receive")}><PackageCheck size={18} /> Nhận hàng</button>}
      </div>}
    </>}
  </>;
}

export function StockDetail({ data, doc, openSource }: { data: Workspace; doc: StockDocument; openSource: (id: string) => void }) {
  const source = doc.sales_order_no ?? doc.purchase_order_no;
  return <>
    <Facts facts={[["Loại phiếu", <StockBadge key="type" value={doc.document_type} />], ["Ngày ghi sổ", formatDate(doc.posted_on)],
      ["Người duyệt", doc.approved_by], ["Đơn nguồn", source ?? "Số dư ban đầu"]]} />
    <div className="detail-table"><Table><thead><tr><th>SKU</th><th>Sản phẩm</th><th>Đơn vị</th><th className="numeric">Biến động</th></tr></thead>
      <tbody>{doc.items.map(item => {
        const product = data.products.find(product => product.sku === item.sku);
        return <tr key={item.sku}><td className="code">{item.sku}</td><td>{product?.name}</td><td>{product && unitLabel[product.stock_unit]}</td>
          <td className={"numeric amount " + (item.quantity_delta > 0 ? "positive" : "negative")}>{item.quantity_delta > 0 ? "+" : "−"}{Math.abs(item.quantity_delta)}</td></tr>;
      })}</tbody></Table></div>
    {source && <div className="dialog-actions"><button className="button secondary-button" onClick={() => openSource(source)}><ArrowLeft size={17} /> Mở đơn nguồn {source}</button></div>}
  </>;
}
