import { useState } from "react";
import { Plus } from "lucide-react";
import { formatDate, isLow, money, purchaseStatusLabel, saleStatusLabel, saleTotal, stockKindLabel, unitLabel, type Workspace } from "@/lib/model";
import { ChannelBadge, Empty, match, OpenButton, PageHeading, PanelTitle, SearchField, Status, StockBadge, Table } from "./ui";

export function SalesRegister({ data, open, create }: { data: Workspace; open: (id: string) => void; create: () => void }) {
  const [search, setSearch] = useState("");
  const [channel, setChannel] = useState("");
  const [status, setStatus] = useState("");
  const rows = data.sales.filter(order => (!channel || order.channel === channel) && (!status || order.status === status)
    && match(search, order.order_no, order.customer_name, order.external_order_no, ...order.items.map(item => item.sku)));
  return <>
    <PageHeading title="Đơn bán" subtitle="Tiếp nhận và xử lý các đơn bán."
      actions={<button className="button primary" onClick={create}><Plus size={18} /> Tạo đơn bán</button>} />
    <section className="panel">
      <div className="toolbar">
        <SearchField value={search} onChange={setSearch} placeholder="Tìm mã đơn, khách hàng, mã sàn hoặc SKU" />
        <select aria-label="Kênh bán" value={channel} onChange={event => setChannel(event.target.value)}>
          <option value="">Tất cả kênh</option><option value="WHOLESALE">Bán sỉ</option><option value="MARKETPLACE">Walmart Marketplace</option>
        </select>
        <select aria-label="Trạng thái đơn bán" value={status} onChange={event => setStatus(event.target.value)}>
          <option value="">Tất cả trạng thái</option>{Object.entries(saleStatusLabel).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <span className="result-count">{rows.length} đơn</span>
      </div>
      {!rows.length ? <Empty text="Thử đổi tìm kiếm hoặc bộ lọc." /> : <Table>
        <thead><tr><th>Mã đơn</th><th>Khách hàng</th><th>Kênh bán</th><th>Mã SKU</th><th>Ngày đặt</th><th className="numeric">Tổng tiền</th><th>Trạng thái</th><th><span className="sr-only">Chi tiết</span></th></tr></thead>
        <tbody>{rows.map(order => <tr key={order.order_no}>
          <td><button className="table-link" onClick={() => open(order.order_no)}>{order.order_no}</button>{order.external_order_no && <span className="cell-sub">{order.external_order_no}</span>}</td>
          <td>{order.customer_name}</td><td><ChannelBadge value={order.channel} /></td>
          <td><div className="sku-list">{[...new Set(order.items.map(item => item.sku))].map(sku =>
            <span className="code" key={sku}>{sku}</span>)}</div></td>
          <td>{formatDate(order.placed_on)}</td>
          <td className="numeric amount">{money(saleTotal(order))}</td><td><Status value={order.status} /></td>
          <td><OpenButton name={order.order_no} onClick={() => open(order.order_no)} /></td>
        </tr>)}</tbody>
      </Table>}
    </section>
  </>;
}

export function InvoiceRegister({ data, open }: { data: Workspace; open: (id: string) => void }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const rows = data.invoices.flatMap(invoice => {
    const order = data.sales.find(item => item.order_no === invoice.sales_order_no);
    return order && (!status || invoice.status === status) && match(search, invoice.invoice_no, order.order_no, order.customer_name, order.external_order_no)
      ? [{ invoice, order }] : [];
  });
  return <>
    <PageHeading title="Hóa đơn" subtitle="Xem và in Invoice đã phát hành từ đơn bán tương ứng." />
    <section className="panel">
      <div className="toolbar"><SearchField value={search} onChange={setSearch} placeholder="Tìm mã hóa đơn, mã đơn hoặc khách hàng" />
        <select aria-label="Trạng thái hóa đơn" value={status} onChange={event => setStatus(event.target.value)}>
          <option value="">Tất cả trạng thái</option><option value="ISSUED">Đã phát hành</option><option value="VOID">Đã hủy</option>
        </select><span className="result-count">{rows.length} hóa đơn</span></div>
      {!rows.length ? <Empty text="Thử tìm theo mã hóa đơn hoặc mã đơn." /> : <Table>
        <thead><tr><th>Số hóa đơn</th><th>Đơn bán</th><th>Khách hàng</th><th>Ngày phát hành</th><th className="numeric">Tổng tiền</th><th>Trạng thái</th><th><span className="sr-only">Chi tiết</span></th></tr></thead>
        <tbody>{rows.map(({ invoice, order }) => <tr key={invoice.invoice_no}>
          <td><button className="table-link" onClick={() => open(invoice.invoice_no)}>{invoice.invoice_no}</button></td>
          <td>{order.order_no}</td><td>{order.customer_name}</td><td>{formatDate(invoice.issued_on)}</td>
          <td className="numeric amount">{money(saleTotal(order))}</td><td><Status value={invoice.status} /></td>
          <td><OpenButton name={invoice.invoice_no} onClick={() => open(invoice.invoice_no)} /></td>
        </tr>)}</tbody>
      </Table>}
    </section>
  </>;
}

export function PurchaseRegister({ data, open, create }: { data: Workspace; open: (id: string) => void; create: () => void }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const rows = data.purchases.flatMap(order => {
    const supplier = data.suppliers.find(item => item.supplier_code === order.supplier_code);
    return (!status || status === order.status) && match(search, order.order_no, supplier?.name, ...order.items.map(item => item.sku))
      ? [{ order, supplier }] : [];
  });
  return <>
    <PageHeading title="Đơn nhập" subtitle="Giám sát việc đặt hàng từ nhà cung cấp và số lượng thực nhận."
      actions={<button className="button primary" onClick={create}><Plus size={18} /> Tạo đơn nhập</button>} />
    <section className="panel">
      <div className="toolbar"><SearchField value={search} onChange={setSearch} placeholder="Tìm mã đơn nhập, nhà cung cấp hoặc SKU" />
        <select aria-label="Trạng thái đơn nhập" value={status} onChange={event => setStatus(event.target.value)}>
          <option value="">Tất cả trạng thái</option>{Object.entries(purchaseStatusLabel).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select><span className="result-count">{rows.length} đơn nhập</span></div>
      {!rows.length ? <Empty text="Thử đổi tìm kiếm hoặc bộ lọc." /> : <Table>
        <thead><tr><th>Mã đơn nhập</th><th>Nhà cung cấp</th><th>Ngày tạo</th><th>Ngày dự kiến</th><th className="numeric">Dòng hàng</th><th>Trạng thái</th><th><span className="sr-only">Chi tiết</span></th></tr></thead>
        <tbody>{rows.map(({ order, supplier }) => <tr key={order.order_no}>
          <td><button className="table-link" onClick={() => open(order.order_no)}>{order.order_no}</button></td><td>{supplier?.name}</td>
          <td>{formatDate(order.created_on)}</td><td>{formatDate(order.expected_on)}</td><td className="numeric">{order.items.length}</td>
          <td><Status value={order.status} /></td><td><OpenButton name={order.order_no} onClick={() => open(order.order_no)} /></td>
        </tr>)}</tbody>
      </Table>}
    </section>
  </>;
}

export function StockRegister({ data, open, create, initialLow = false }: {
  data: Workspace; open: (id: string) => void; create: (sku?: string) => void; initialLow?: boolean;
}) {
  const [view, setView] = useState<"balance" | "log">("balance");
  const [search, setSearch] = useState("");
  const [low, setLow] = useState(initialLow);
  const [type, setType] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const products = data.products.filter(product => (!low || isLow(product)) && match(search, product.sku, product.name));
  const log = data.stock.filter(doc => (!type || doc.document_type === type) && (!from || doc.posted_on >= from) && (!to || doc.posted_on <= to)
    && match(search, doc.document_no, doc.sales_order_no, doc.purchase_order_no, ...doc.items.flatMap(item => [
      item.sku, data.products.find(product => product.sku === item.sku)?.name
    ])));
  return <>
    <PageHeading title="Kho hàng" subtitle="Đối chiếu lượng tồn thực tế và lịch sử biến động tại kho."
      actions={<button className="button primary" onClick={() => create()}><Plus size={18} /> Tạo đơn nhập</button>} />
    <div className="tab-switch" aria-label="Sổ kho">
      <button className={view === "balance" ? "active" : ""} onClick={() => setView("balance")}>Tồn hiện tại</button>
      <button className={view === "log" ? "active" : ""} onClick={() => setView("log")}>Lịch sử nhập xuất</button>
    </div>
    <section className="panel">
      <PanelTitle title={view === "balance" ? "Tồn theo SKU" : "Chứng từ kho"} />
      <div className="toolbar">
        <SearchField value={search} onChange={setSearch} placeholder={view === "balance" ? "Tìm SKU hoặc tên sản phẩm" : "Tìm số phiếu, đơn gốc hoặc SKU"} />
        {view === "balance" ? <label className="checkbox-pill"><input type="checkbox" checked={low} onChange={event => setLow(event.target.checked)} /> Chỉ xem tồn thấp</label>
          : <><select aria-label="Loại phiếu" value={type} onChange={event => setType(event.target.value)}><option value="">Tất cả loại phiếu</option>
            {Object.entries(stockKindLabel).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>
            <label className="inline-field">Từ <input aria-label="Từ ngày" type="date" value={from} onChange={event => setFrom(event.target.value)} /></label>
            <label className="inline-field">Đến <input aria-label="Đến ngày" type="date" value={to} onChange={event => setTo(event.target.value)} /></label></>}
      </div>
      {view === "balance" ? (products.length ? <Table>
        <thead><tr><th>SKU</th><th>Sản phẩm</th><th>Đơn vị</th><th className="numeric">Tồn thực tế</th><th className="numeric">Ngưỡng</th><th className="numeric">Đang chờ nhập</th><th>Thao tác</th></tr></thead>
        <tbody>{products.map(product => <tr key={product.sku}><td className="code">{product.sku}</td><td>{product.name}</td><td>{unitLabel[product.stock_unit]}</td>
          <td className="numeric amount">{isLow(product) ? <span className="low-value">{product.on_hand}</span> : product.on_hand}</td>
          <td className="numeric">{product.reorder_point}</td><td className="numeric">{product.on_order}</td>
          <td>{isLow(product) && <button className="text-button" onClick={() => create(product.sku)}>Đặt thêm <Plus size={15} /></button>}</td></tr>)}</tbody>
      </Table> : <Empty />) : (log.length ? <Table>
        <thead><tr><th>Số phiếu</th><th>Ngày ghi sổ</th><th>Loại</th><th>Đơn nguồn</th><th>Người duyệt</th><th><span className="sr-only">Chi tiết</span></th></tr></thead>
        <tbody>{log.map(doc => <tr key={doc.document_no}><td><button className="table-link" onClick={() => open(doc.document_no)}>{doc.document_no}</button></td>
          <td>{formatDate(doc.posted_on)}</td><td><StockBadge value={doc.document_type} /></td><td>{doc.sales_order_no ?? doc.purchase_order_no ?? "—"}</td>
          <td>{doc.approved_by}</td><td><OpenButton name={doc.document_no} onClick={() => open(doc.document_no)} /></td></tr>)}</tbody>
      </Table> : <Empty />)}
    </section>
  </>;
}
