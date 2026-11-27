import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { Action, ActionResult } from "@/lib/actions";
import { money, unitLabel, type Product } from "@/lib/model";
import { Message } from "./ui";

export type Commit = (action: Action) => Promise<ActionResult>;
export interface Line { sku: string; quantity: number; price: string }
export const blankLine = (): Line => ({ sku: "", quantity: 1, price: "" });

export function initialLine(products: Product[], sku?: string): Line {
  const product = products.find(item => item.sku === sku && item.is_active);
  return product ? { sku: product.sku, quantity: 1, price: (product.unit_price_minor / 100).toFixed(2) } : blankLine();
}

export function useOperation() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try { await work(); }
    catch (issue) { setError(issue instanceof Error ? issue.message : "Không thể hoàn thành thao tác."); }
    finally { setBusy(false); }
  }
  return { busy, error, submit };
}

export function LineEditor({ products, lines, setLines, priced }: {
  products: Product[]; lines: Line[]; setLines: (lines: Line[]) => void; priced?: boolean;
}) {
  function change(index: number, fields: Partial<Line>) {
    setLines(lines.map((line, current) => current === index ? { ...line, ...fields } : line));
  }
  return <fieldset className="line-editor">
    <legend>Dòng hàng</legend>
    {lines.map((line, index) => {
      const selected = products.find(product => product.sku === line.sku);
      return <div className={"editor-line" + (priced ? " priced" : "")} key={index}>
        <label>Sản phẩm
          <select aria-label={"Sản phẩm dòng " + (index + 1)} required value={line.sku}
            onChange={event => { const item = initialLine(products, event.target.value); change(index, { sku: item.sku, price: item.price }); }}>
            <option value="">Chọn SKU</option>
            {products.filter(product => product.is_active || product.sku === line.sku).map(product =>
              <option key={product.sku} value={product.sku} disabled={!product.is_active}>{product.sku} · {product.name}</option>)}
          </select>
        </label>
        <label>Số lượng{selected && " (" + unitLabel[selected.stock_unit] + ")"}
          <input aria-label={"Số lượng dòng " + (index + 1)} required type="number" min="1" max="100000"
            value={line.quantity || ""} onChange={event => change(index, { quantity: Number(event.target.value) })} />
        </label>
        {priced && <label>Đơn giá (USD)<input aria-label={"Đơn giá dòng " + (index + 1)}
          required type="number" min="0" max="100000" step="0.01" value={line.price} onChange={event => change(index, { price: event.target.value })} /></label>}
        <button type="button" className="icon-button edit-remove" disabled={lines.length === 1} aria-label={"Xóa dòng " + (index + 1)}
          onClick={() => setLines(lines.filter((_, current) => current !== index))}><Trash2 size={17} /></button>
      </div>;
    })}
    <button type="button" className="text-button" onClick={() => setLines([...lines, blankLine()])}><Plus size={17} /> Thêm dòng hàng</button>
  </fieldset>;
}

export const asMinor = (price: string) => Math.round(Number(price) * 100);
export const lineTotal = (lines: Line[]) => lines.reduce((sum, line) => sum + line.quantity * asMinor(line.price), 0);

export function FormFooter({ close, submit, busy, error }: { close: () => void; submit: string; busy: boolean; error: string }) {
  return <>{error && <Message>{error}</Message>}
    <div className="dialog-actions"><button className="button secondary-button" type="button" onClick={close}>Đóng</button>
      <button className="button primary" type="submit" disabled={busy}>{busy ? "Đang lưu…" : submit}</button></div></>;
}

export function Total({ value }: { value: number }) {
  return <div className="form-total"><span>Tổng tiền</span><strong>{money(value)}</strong></div>;
}
