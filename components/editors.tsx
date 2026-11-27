import { useEffect, useState } from "react";
import { ImagePlus, Printer } from "lucide-react";
import { formatDate, maxProductImageBytes, money, unitLabel, type Channel, type Product, type PurchaseOrder, type SalesOrder, type Workspace } from "@/lib/model";
import { asMinor, blankLine, FormFooter, initialLine, LineEditor, lineTotal, Total, useOperation, type Commit } from "./form-shared";
import { Message, productImageSrc, Table } from "./ui";

export function SalesEditor({ data, order, commit, done, close }: {
  data: Workspace; order?: SalesOrder; commit: Commit; done: (id: string) => void; close: () => void;
}) {
  const [channel, setChannel] = useState<Channel>(order?.channel ?? "WHOLESALE");
  const [customer, setCustomer] = useState(order?.customer_name ?? "");
  const [external, setExternal] = useState(order?.external_order_no ?? "");
  const [shipTo, setShipTo] = useState(order?.ship_to ?? "");
  const [billTo, setBillTo] = useState(order?.bill_to ?? "");
  const [same, setSame] = useState(false);
  const [lines, setLines] = useState(order?.items.map(item => ({ sku: item.sku, quantity: item.quantity,
    price: (item.unit_price_minor / 100).toFixed(2) })) ?? [blankLine()]);
  const task = useOperation();
  return <form className="editor" onSubmit={event => {
    event.preventDefault();
    void task.submit(async () => {
      const { id } = await commit({
        type: "save_sale", order_no: order?.order_no, channel, customer_name: customer,
        external_order_no: channel === "MARKETPLACE" ? external : undefined,
        ship_to: shipTo, bill_to: same ? shipTo : billTo,
        items: lines.map(line => ({ sku: line.sku, quantity: line.quantity, unit_price_minor: asMinor(line.price) })),
      });
      done(id);
    });
  }}>
    <div className="form-grid">
      <label>Kênh bán<select value={channel} onChange={event => setChannel(event.target.value as Channel)}>
        <option value="WHOLESALE">Bán sỉ</option><option value="MARKETPLACE">Walmart Marketplace</option>
      </select></label>
      <label>Khách hàng<input required maxLength={120} value={customer} onChange={event => setCustomer(event.target.value)} placeholder="Tên doanh nghiệp hoặc người mua" /></label>
      {channel === "MARKETPLACE" && <label className="span-two">Mã đơn Walmart<input required maxLength={100} value={external}
        onChange={event => setExternal(event.target.value)} placeholder="Nhập mã đơn trên sàn" /></label>}
      <label>Địa chỉ giao hàng<input maxLength={250} value={shipTo} onChange={event => setShipTo(event.target.value)} /></label>
      <label>Địa chỉ lập hóa đơn<input maxLength={250} value={same ? shipTo : billTo} disabled={same} onChange={event => setBillTo(event.target.value)} /></label>
      <label className="check-label span-two"><input type="checkbox" checked={same} onChange={event => setSame(event.target.checked)} /> Dùng địa chỉ giao hàng cho hóa đơn</label>
    </div>
    <LineEditor products={data.products} lines={lines} setLines={setLines} priced />
    <Total value={lineTotal(lines)} />
    <FormFooter close={close} submit="Lưu đơn bán" busy={task.busy} error={task.error} />
  </form>;
}

export function PurchaseEditor({ data, order, sku, commit, done, close }: {
  data: Workspace; order?: PurchaseOrder; sku?: string; commit: Commit; done: (id: string) => void; close: () => void;
}) {
  const [supplier, setSupplier] = useState(order?.supplier_code ?? "");
  const [date, setDate] = useState(order?.expected_on ?? "");
  const [lines, setLines] = useState(order?.items.map(item => ({ ...item, price: "" })) ?? [initialLine(data.products, sku)]);
  const task = useOperation();
  return <form className="editor" onSubmit={event => {
    event.preventDefault();
    void task.submit(async () => {
      const { id } = await commit({ type: "save_purchase", order_no: order?.order_no, supplier_code: supplier,
        expected_on: date || undefined, items: lines.map(({ sku, quantity }) => ({ sku, quantity })) });
      done(id);
    });
  }}>
    <div className="form-grid">
      <label>Nhà cung cấp<select required value={supplier} onChange={event => setSupplier(event.target.value)}>
        <option value="">Chọn nhà cung cấp</option>{data.suppliers.map(item => <option value={item.supplier_code} key={item.supplier_code}>{item.name}</option>)}
      </select></label>
      <label>Ngày dự kiến nhận<input type="date" value={date} onChange={event => setDate(event.target.value)} /></label>
    </div>
    <LineEditor products={data.products} lines={lines} setLines={setLines} />
    <FormFooter close={close} submit="Lưu đơn nhập" busy={task.busy} error={task.error} />
  </form>;
}

const productImageTypes = ["image/jpeg", "image/png", "image/webp"];

async function readProductImage(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const encoded = String(reader.result).split(",")[1];
      if (encoded) resolve(encoded);
      else reject(new Error("Không đọc được ảnh sản phẩm."));
    };
    reader.onerror = () => reject(new Error("Không đọc được ảnh sản phẩm."));
    reader.readAsDataURL(file);
  });
}

export function ProductEditor({ product, commit, done, close }: { product?: Product; commit: Commit; done: () => void; close: () => void }) {
  const task = useOperation();
  const [photo, setPhoto] = useState<File>();
  const [preview, setPreview] = useState<string>();
  const [photoError, setPhotoError] = useState("");
  const source = preview ?? (product && productImageSrc(product));

  useEffect(() => {
    const url = photo && URL.createObjectURL(photo);
    setPreview(url);
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [photo]);
  return <form className="editor" onSubmit={event => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const field = (key: string) => String(fields.get(key) ?? "");
    void task.submit(async () => {
      await commit({
        type: "save_product", existing: Boolean(product), sku: product?.sku ?? field("sku").trim().toUpperCase(),
        name: field("name"), name_en: product?.name_en, brand: field("brand"), category: field("category"),
        packaging: field("packaging"), stock_unit: product?.stock_unit ?? (field("stock_unit") === "PACK" ? "PACK" : "CARTON"),
        unit_price_minor: asMinor(field("price")), reorder_point: Number(field("threshold")), is_active: fields.has("active"),
        image_base64: photo ? await readProductImage(photo) : undefined,
      });
      done();
    });
  }}>
    <div className="form-grid">
      <label>SKU<input name="sku" required maxLength={36} readOnly={Boolean(product)} defaultValue={product?.sku} pattern="[A-Za-z0-9_\-]+" /></label>
      <label>Tên sản phẩm<input name="name" required maxLength={160} defaultValue={product?.name} /></label>
      <label>Thương hiệu<input name="brand" maxLength={80} defaultValue={product?.brand ?? ""} /></label>
      <label>Nhóm hàng<input name="category" required maxLength={80} defaultValue={product?.category} /></label>
      <label>Quy cách<input name="packaging" required maxLength={120} defaultValue={product?.packaging} placeholder="Ví dụ 320 ml × 24 lon" /></label>
      <label>Đơn vị tồn<select name="stock_unit" disabled={Boolean(product)} defaultValue={product?.stock_unit ?? "CARTON"}><option value="CARTON">Thùng</option><option value="PACK">Gói</option></select></label>
      <label>Đơn giá (USD)<input name="price" type="number" min="0" max="100000" step="0.01" required defaultValue={product ? (product.unit_price_minor / 100).toFixed(2) : ""} /></label>
      <label>Ngưỡng tồn thấp<input name="threshold" type="number" min="0" max="100000" required defaultValue={product?.reorder_point ?? 0} /></label>
      <label className="check-label span-two"><input name="active" type="checkbox" defaultChecked={product?.is_active ?? true} /> Đang kinh doanh</label>
    </div>
    <div className="product-photo-field">
      <div className="product-photo-preview">
        {source ? <img src={source} alt="Xem trước ảnh sản phẩm" /> : <ImagePlus size={26} aria-hidden="true" />}
      </div>
      <div className="product-photo-input">
        <label>Ảnh sản phẩm<input type="file" accept={productImageTypes.join(",")} aria-describedby="product-photo-hint"
          onChange={event => {
            const selected = event.target.files?.[0];
            let error = "";
            if (selected) {
              if (selected.size > maxProductImageBytes) error = "Ảnh sản phẩm tối đa 2 MB.";
              else if (!productImageTypes.includes(selected.type)) error = "Chọn tệp ảnh JPG, PNG hoặc WebP.";
            }
            setPhotoError(error);
            setPhoto(error ? undefined : selected);
            if (error) event.target.value = "";
          }} /></label>
        <small id="product-photo-hint">JPG, PNG hoặc WebP, tối đa 2 MB. Ảnh được cập nhật khi bấm Lưu sản phẩm.</small>
      </div>
    </div>
    {photoError && <Message>{photoError}</Message>}
    <FormFooter close={close} submit="Lưu sản phẩm" busy={task.busy} error={task.error} />
  </form>;
}

export function QuoteEditor({ products, sku }: { products: Product[]; sku?: string }) {
  const [lines, setLines] = useState([initialLine(products, sku)]);
  const [buyer, setBuyer] = useState("");
  const [preview, setPreview] = useState(false);
  const quote = lines.flatMap(line => {
    const product = products.find(item => item.sku === line.sku);
    return product ? [{ line, product }] : [];
  });
  const valid = quote.length === lines.length && lines.every(line => line.quantity > 0 && line.price !== "");
  if (preview) return <>
    <article className="printable paper">
      <div className="paper-heading"><div><small>G-CHOICE BY LNS CORPORATION</small><h2>Báo giá</h2></div><strong>USD</strong></div>
      <div className="paper-meta"><span>Khách hàng <strong>{buyer || "Khách hàng"}</strong></span><span>Ngày lập <strong>{formatDate(new Date().toISOString().slice(0, 10))}</strong></span></div>
      <Table><thead><tr><th>Sản phẩm</th><th>Quy cách</th><th>SL</th><th className="numeric">Đơn giá</th><th className="numeric">Thành tiền</th></tr></thead>
        <tbody>{quote.map(({ line, product }, index) => <tr key={index}><td><strong>{product.name}</strong><small className="cell-sub">{product.sku}</small></td><td>{product.packaging}</td>
          <td>{line.quantity} {unitLabel[product.stock_unit]}</td><td className="numeric">{money(asMinor(line.price))}</td>
          <td className="numeric">{money(line.quantity * asMinor(line.price))}</td></tr>)}</tbody></Table>
      <Total value={lineTotal(lines)} />
    </article>
    <div className="dialog-actions"><button className="button secondary-button" onClick={() => setPreview(false)}>Sửa báo giá</button>
      <button className="button primary" onClick={() => window.print()}><Printer size={17} /> In báo giá</button></div>
  </>;
  return <form className="editor" onSubmit={event => { event.preventDefault(); if (valid) setPreview(true); }}>
    <label>Khách hàng<input value={buyer} onChange={event => setBuyer(event.target.value)} maxLength={120} placeholder="Tên khách nhận báo giá" /></label>
    <LineEditor products={products} lines={lines} setLines={setLines} priced />
    <Total value={lineTotal(lines)} />
    <Message tone="info">Báo giá là bản xem trước, chưa ghi đơn bán hay thay đổi tồn kho.</Message>
    <div className="dialog-actions"><button className="button primary" type="submit" disabled={!valid}>Xem báo giá</button></div>
  </form>;
}
