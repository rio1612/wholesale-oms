import { useState } from "react";
import { ArrowRight, FileText, Plus } from "lucide-react";
import { isLow, money, unitLabel, type Product } from "@/lib/model";
import { Empty, match, PageHeading, ProductImage, SearchField } from "./ui";

export function Catalogue({ products, onQuote, onEdit }: {
  products: Product[]; onQuote: (sku?: string) => void; onEdit: (sku?: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const categories = Array.from(new Set(products.map(product => product.category))).sort();
  const visible = products.filter(product => (!category || product.category === category)
    && match(search, product.sku, product.name, product.name_en, product.brand))
    .sort((first, second) => Number(second.source_page === 5) - Number(first.source_page === 5));
  return <>
    <PageHeading title="Danh mục sản phẩm" subtitle="Tra SKU và giá bán để lập báo giá."
      actions={<><button className="button secondary-button" onClick={() => onEdit()}><Plus size={18} /> Thêm sản phẩm</button>
        <button className="button primary" onClick={() => onQuote()}><FileText size={17} /> Báo giá nhanh</button></>} />
    <div className="toolbar catalogue-toolbar">
      <SearchField value={search} onChange={setSearch} placeholder="Tìm tên sản phẩm, SKU hoặc thương hiệu" />
      <select aria-label="Nhóm hàng" value={category} onChange={event => setCategory(event.target.value)}>
        <option value="">Tất cả nhóm hàng</option>{categories.map(value => <option key={value}>{value}</option>)}
      </select>
      <span className="result-count">{visible.length} sản phẩm</span>
    </div>
    {visible.length === 0 ? <div className="panel"><Empty text="Thử tìm theo SKU hoặc đổi nhóm hàng." /></div> : <div className="product-grid">
      {visible.map(product => <article className="product-card" key={product.sku}>
        <button className="product-visual" aria-label={"Chi tiết " + product.sku} onClick={() => onEdit(product.sku)}>
          <ProductImage product={product} />
          {!product.is_active ? <span className="pill muted product-flag">Ngừng bán</span> : isLow(product) && <span className="pill warn product-flag">Tồn thấp</span>}
        </button>
        <div className="product-content">
          <p className="product-meta">{product.sku}{product.brand && " · " + product.brand}</p>
          <h2>{product.name}</h2>
          <p className="product-pack">{product.packaging}</p>
          <div className="product-bottom">
            <span><strong>{money(product.unit_price_minor)}</strong><small> / {unitLabel[product.stock_unit]}</small></span>
            {product.is_active && <button className="text-button" onClick={() => onQuote(product.sku)}>Báo giá <ArrowRight size={15} /></button>}
          </div>
        </div>
      </article>)}
    </div>}
  </>;
}
