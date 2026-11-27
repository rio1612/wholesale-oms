import { useEffect, useRef, type ReactNode } from "react";
import { AlertCircle, ArrowDownLeft, ArrowUpRight, ChevronRight, Package, Search, X } from "lucide-react";
import { channelLabel, purchaseStatusLabel, saleStatusLabel, stockKindLabel, type Channel, type Product, type StockKind } from "@/lib/model";

export function SearchField({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder: string }) {
  return <label className="search-field"><Search size={17} aria-hidden="true" />
    <input aria-label={placeholder} placeholder={placeholder} value={value} onChange={event => onChange(event.target.value)} />
    {value && <button className="icon-button small" type="button" aria-label="Xóa tìm kiếm" onClick={() => onChange("")}><X size={15} /></button>}
  </label>;
}

export function match(query: string, ...values: (string | null | undefined)[]) {
  const normalize = (source: string) => source.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/đ/g, "d");
  const needle = normalize(query.trim());
  return !needle || values.some(value => value && normalize(value).includes(needle));
}

export function Status({ value }: { value: keyof typeof saleStatusLabel | keyof typeof purchaseStatusLabel | "ISSUED" | "VOID" }) {
  const names = { ...saleStatusLabel, ...purchaseStatusLabel, ISSUED: "Đã phát hành", VOID: "Đã hủy" };
  const tone = ["ISSUED", "RECEIVED", "SHIPPED"].includes(value) ? "good"
    : ["AWAITING_SHIPMENT", "ORDERED"].includes(value) ? "warn" : value === "DRAFT" ? "neutral" : "muted";
  return <span className={"pill " + tone}><span className="dot" />{names[value]}</span>;
}

export function ChannelBadge({ value }: { value: Channel }) {
  return <span className={"pill channel " + (value === "WHOLESALE" ? "blue" : "indigo")}>{channelLabel[value]}</span>;
}

export function StockBadge({ value }: { value: StockKind }) {
  const Icon = value === "RECEIPT" ? ArrowDownLeft : value === "SHIPMENT" ? ArrowUpRight : Package;
  return <span className={"pill " + (value === "RECEIPT" ? "good" : value === "SHIPMENT" ? "blue" : "neutral")}><Icon size={13} />{stockKindLabel[value]}</span>;
}

export function PageHeading({ title, subtitle, actions }: { title: string; subtitle: string; actions?: ReactNode }) {
  return <header className="page-heading">
    <div><h1>{title}</h1><p>{subtitle}</p></div>
    {actions && <div className="button-row">{actions}</div>}
  </header>;
}

export function PanelTitle({ title, sub, right }: { title: string; sub?: string; right?: ReactNode }) {
  return <header className="panel-title"><div><h2>{title}</h2>{sub && <p>{sub}</p>}</div>{right}</header>;
}

export function Empty({ title = "Không tìm thấy dữ liệu", text }: { title?: string; text?: string }) {
  return <div className="empty-state"><Package size={24} /><strong>{title}</strong>{text && <p>{text}</p>}</div>;
}

export function Table({ children }: { children: ReactNode }) {
  return <div className="table-scroll"><table>{children}</table></div>;
}

export function OpenButton({ name, onClick }: { name: string; onClick: () => void }) {
  return <button type="button" className="icon-button row-open" aria-label={"Mở " + name} onClick={onClick}><ChevronRight size={17} /></button>;
}

export function productImageSrc(product: Product) {
  if (product.image_version) return "/api/product-image?sku=" + encodeURIComponent(product.sku) + "&v=" + product.image_version;
  return product.source_page === 5 ? "/catalogue/" + product.sku + ".webp" : undefined;
}

export function ProductImage({ product }: { product: Product }) {
  const source = productImageSrc(product);
  if (!source) return <div className="product-placeholder"><Package size={36} strokeWidth={1.3} /></div>;
  return <img className="catalogue-image" src={source} alt={product.name} loading="lazy" />;
}

export function Message({ children, tone = "error" }: { children: ReactNode; tone?: "error" | "info" | "success" }) {
  return <div className={"message " + tone} role={tone === "error" ? "alert" : "status"}><AlertCircle size={17} />{children}</div>;
}

export function Modal({ title, caption, close, children, wide = false }: {
  title: string; caption?: string; close: () => void; children: ReactNode; wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => { if (dialog?.open) dialog.close(); };
  }, []);
  return <dialog ref={ref} className={"dialog" + (wide ? " wide" : "")} aria-labelledby="modal-title"
    onCancel={event => { event.preventDefault(); close(); }}>
    <header className="dialog-header"><div>{caption && <div className="dialog-caption">{caption}</div>}<h2 id="modal-title">{title}</h2></div>
      <button className="icon-button" aria-label="Đóng" onClick={close}><X size={22} /></button>
    </header>
    <div className="dialog-body">{children}</div>
  </dialog>;
}
