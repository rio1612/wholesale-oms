import { ArrowDownToLine, ArrowRight, CircleAlert, PackageOpen, Plus, ShoppingBag } from "lucide-react";
import { formatDate, isLow, money, saleTotal, unitLabel, type Workspace } from "@/lib/model";
import { ChannelBadge, Empty, OpenButton, PageHeading, PanelTitle, Status, Table } from "./ui";

export function Dashboard({ data, onNewSale, onSale, onOpenSales, onOpenStock, onNewPurchase }: {
  data: Workspace; onNewSale: () => void; onSale: (id: string) => void;
  onOpenSales: () => void; onOpenStock: () => void; onNewPurchase: (sku: string) => void;
}) {
  const low = data.products.filter(isLow);
  const wholesale = data.sales.filter(order => order.channel === "WHOLESALE").length;
  const marketplace = data.sales.length - wholesale;
  const counts = [
    { name: "Đơn bán", number: data.sales.length, detail: wholesale + " bán sỉ · " + marketplace + " Walmart", icon: ShoppingBag, tone: "teal" },
    { name: "Chờ xuất kho", number: data.sales.filter(order => order.status === "AWAITING_SHIPMENT").length, detail: "Đơn đã có hóa đơn", icon: PackageOpen, tone: "blue" },
    { name: "SKU tồn thấp", number: low.length, detail: "Tồn chạm hoặc dưới ngưỡng", icon: CircleAlert, tone: "amber" },
    { name: "Đơn nhập đang về", number: data.purchases.filter(order => order.status === "ORDERED").length, detail: "Đã đặt nhà cung cấp", icon: ArrowDownToLine, tone: "violet" },
  ];
  return <>
    <PageHeading title="Dashboard" subtitle="Theo dõi đơn bán, tồn kho và các đơn nhập đang chờ."
      actions={<button className="button primary" onClick={onNewSale}><Plus size={19} /> Tạo đơn bán</button>} />
    <div className="stats-grid">
      {counts.map(({ name, number, detail, icon: Icon, tone }) => <article className="stat-card" key={name} aria-label={name}>
        <div className={"stat-icon " + tone}><Icon size={20} strokeWidth={1.9} /></div>
        <div><p>{name}</p><strong data-testid={tone === "amber" ? "low-stock-count" : undefined}>{number}</strong><small>{detail}</small></div>
      </article>)}
    </div>
    <div className="dashboard-grid">
      <section className="panel low-panel">
        <PanelTitle title="Cảnh báo tồn thấp" sub="Mặt hàng cần kiểm tra để đặt thêm."
          right={<button className="text-button" onClick={onOpenStock}>Xem kho <ArrowRight size={16} /></button>} />
        {low.length === 0 ? <Empty title="Mọi mặt hàng đều đang trên ngưỡng" /> : <Table>
          <thead><tr><th>Sản phẩm</th><th className="numeric">Tồn</th><th className="numeric">Ngưỡng</th><th className="numeric">Đang về</th><th><span className="sr-only">Thao tác</span></th></tr></thead>
          <tbody>{low.map(product => <tr key={product.sku}>
            <td><span className="cell-main">{product.name}</span><span className="cell-sub">{product.sku} · {unitLabel[product.stock_unit]}</span></td>
            <td className="numeric"><span className="low-value">{product.on_hand}</span></td>
            <td className="numeric secondary">{product.reorder_point}</td>
            <td className="numeric secondary">{product.on_order || "—"}</td>
            <td><button className="icon-button small" aria-label={"Đặt thêm " + product.sku} title="Tạo đơn nhập" onClick={() => onNewPurchase(product.sku)}><Plus size={17} /></button></td>
          </tr>)}</tbody>
        </Table>}
      </section>
      <section className="panel recent-panel">
        <PanelTitle title="Đơn bán gần đây" sub="Theo dõi việc tiếp nhận, xuất hàng từ kênh bán sỉ và Walmart Marketplace"
          right={<button className="text-button" onClick={onOpenSales}>Tất cả đơn <ArrowRight size={16} /></button>} />
        <Table><thead><tr><th>Đơn hàng</th><th>Khách hàng</th><th>Kênh</th><th className="numeric">Tổng tiền</th><th>Trạng thái</th><th><span className="sr-only">Chi tiết</span></th></tr></thead>
          <tbody>{data.sales.slice(0, 5).map(order => <tr key={order.order_no}>
            <td><button className="table-link" onClick={() => onSale(order.order_no)}>{order.order_no}</button><span className="cell-sub">{formatDate(order.placed_on)}</span></td>
            <td>{order.customer_name}</td><td><ChannelBadge value={order.channel} /></td>
            <td className="numeric amount">{money(saleTotal(order))}</td><td><Status value={order.status} /></td>
            <td><OpenButton name={order.order_no} onClick={() => onSale(order.order_no)} /></td>
          </tr>)}</tbody>
        </Table>
      </section>
    </div>
  </>;
}
