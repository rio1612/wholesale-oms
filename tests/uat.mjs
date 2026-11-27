import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { chromium, expect, request } from "@playwright/test";

const baseURL = process.env.ODM_UAT_URL ?? "http://127.0.0.1:3210";
const localChrome = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const executablePath = process.env.ODM_CHROME || (existsSync(localChrome) ? localChrome : undefined);
const output = process.env.ODM_UAT_OUTPUT || "test-results";
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ executablePath, headless: true });
const consoleErrors = [];
const browserContext = await browser.newContext({ baseURL, viewport: { width: 1440, height: 1000 } });
const page = await browserContext.newPage();
page.on("pageerror", error => consoleErrors.push(error.message));

const api = await request.newContext({ baseURL });
async function workspace(client = api) {
  const response = await client.get("/api/odm");
  const body = await response.json();
  assert.equal(response.status(), 200, JSON.stringify(body));
  return body.workspace;
}
async function call(action, status = 200, key = randomUUID(), client = api) {
  const response = await client.post("/api/odm", { data: { request_id: key, action } });
  const body = await response.json();
  assert.equal(response.status(), status, JSON.stringify(body));
  return body;
}
const quantity = (data, sku) => data.products.find(product => product.sku === sku).on_hand;
const create = (items, customer = "UAT Wholesale", extra = {}) => ({
  type: "save_sale", channel: "WHOLESALE", customer_name: customer, items, ...extra,
});
const row = (sku, quantity = 1, unit_price_minor = 2400) => ({ sku, quantity, unit_price_minor });

try {
  // Start from the same screen and dataset as a first-time reviewer.
  await page.goto(baseURL);
  await expect(page.getByRole("heading", { name: "Tổng quan vận hành" })).toBeVisible();
  await expect(page.getByTestId("low-stock-count")).toHaveText("3");
  await expect(page.getByRole("heading", { name: "Cảnh báo tồn thấp" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Thử nhanh nghiệp vụ" })).toHaveCount(0);
  await page.screenshot({ path: output + "/dashboard.png", fullPage: true });
  await page.getByRole("button", { name: "Hướng dẫn sử dụng" }).click();
  await expect(page.getByRole("heading", { name: "Hướng dẫn sử dụng" })).toBeVisible();
  await page.getByText("Tạo đơn nhập nháp và đặt bù", { exact: true }).click();
  await expect(page.getByRole("dialog").getByText("Xác nhận đặt hàng", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Đóng", exact: true }).click();

  await page.getByRole("button", { name: "Danh mục", exact: true }).click();
  await expect(page.getByText("13 sản phẩm")).toBeVisible();
  await page.screenshot({ path: output + "/catalogue.png", fullPage: true });
  await page.getByRole("textbox", { name: "Tìm tên sản phẩm, SKU hoặc thương hiệu" }).fill("nuoc mat sai gon");
  await expect(page.getByText("1 sản phẩm")).toBeVisible();
  await page.getByRole("button", { name: "Báo giá", exact: true }).click();
  await page.getByLabel("Số lượng dòng 1").fill("6");
  await page.getByRole("button", { name: "Xem báo giá" }).click();
  await expect(page.getByRole("dialog").getByText("$144.00", { exact: true })).toHaveCount(2);
  await expect(page.getByRole("button", { name: "In báo giá" })).toBeVisible();
  await page.pdf({ path: output + "/quote-print.pdf", preferCSSPageSize: true });
  await page.getByRole("button", { name: "Đóng", exact: true }).click();

  await page.getByRole("button", { name: "Đơn bán", exact: true }).click();
  await page.getByRole("textbox", { name: "Tìm mã đơn, khách hàng, mã sàn hoặc SKU" }).fill("200013751032753");
  await expect(page.getByText("1 đơn", { exact: true })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Mã SKU" })).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "SO-DEMO-001" })).toContainText("17885508381");
  await page.getByRole("textbox", { name: "Tìm mã đơn, khách hàng, mã sàn hoặc SKU" }).fill("17885508381");
  await expect(page.getByRole("button", { name: "SO-DEMO-001", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "SO-DEMO-001", exact: true }).click();
  let dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Elizabeth Lopez")).toBeVisible();
  await expect(dialog.getByRole("columnheader", { name: "Mã SKU" })).toBeVisible();
  await dialog.getByRole("button", { name: /Xem hóa đơn INV-DEMO-001/ }).click();
  await expect(dialog.getByText("Oatmeal Mini Bite 250 g")).toBeVisible();
  await page.pdf({ path: output + "/invoice-print.pdf", preferCSSPageSize: true });
  await dialog.getByRole("button", { name: "Đóng", exact: true }).click();
  console.log("PASS catalogue, quote print and source Walmart invoice");

  // Create and confirm a real UI order, then verify a price edit does not change its invoice.
  await page.getByRole("button", { name: "Tạo đơn bán", exact: true }).click();
  await dialog.getByLabel("Khách hàng", { exact: true }).fill("UAT nhà bán sỉ");
  await dialog.getByLabel("Sản phẩm dòng 1").selectOption("LNS217");
  await dialog.getByLabel("Số lượng dòng 1").fill("2");
  await dialog.getByRole("button", { name: "Lưu đơn bán" }).click();
  await expect(dialog.getByRole("heading", { name: /^SO-\d+/ })).toBeVisible();
  const createdUiOrder = await dialog.getByRole("heading", { level: 2 }).innerText();
  await dialog.getByRole("button", { name: "Xác nhận đơn" }).click();
  await dialog.getByRole("button", { name: /Xem hóa đơn INV-/ }).click();
  await expect(dialog.getByText("$48.00", { exact: true })).toHaveCount(2);
  await dialog.getByRole("button", { name: "Đóng", exact: true }).click();
  await page.getByRole("button", { name: "Danh mục", exact: true }).click();
  await page.getByRole("button", { name: "Chi tiết LNS217" }).click();
  await dialog.getByLabel("Đơn giá (USD)").fill("29.00");
  await dialog.getByRole("button", { name: "Lưu sản phẩm" }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole("button", { name: "Đơn bán", exact: true }).click();
  await page.getByRole("button", { name: createdUiOrder, exact: true }).click();
  await dialog.getByRole("button", { name: /Xem hóa đơn INV-/ }).click();
  await expect(dialog.getByText("$48.00", { exact: true })).toHaveCount(2);
  await dialog.getByRole("button", { name: "Đóng", exact: true }).click();
  console.log("PASS wholesale creation, confirmation and unchanged invoice prices");

  await page.getByRole("button", { name: "Tổng quan", exact: true }).click();
  await page.getByRole("button", { name: "Đơn bán", exact: true }).click();
  await page.getByRole("textbox", { name: "Tìm mã đơn, khách hàng, mã sàn hoặc SKU" }).fill("SO-DEMO-010");
  await page.getByRole("button", { name: "SO-DEMO-010", exact: true }).click();
  await dialog.getByRole("button", { name: "Xuất hàng" }).click();
  await expect(dialog.getByLabel("Người duyệt")).toHaveValue("Kelvin");
  await dialog.getByRole("button", { name: "Xác nhận xuất" }).click();
  await dialog.getByRole("button", { name: "Mở phiếu xuất OUT-DEMO-010" }).click();
  await expect(dialog.getByText("−2", { exact: true })).toBeVisible();
  await expect(dialog.getByText("Kelvin", { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Đóng", exact: true }).click();
  await page.getByRole("button", { name: "Tổng quan", exact: true }).click();
  await expect(page.getByRole("row").filter({ hasText: "LNS217" })).toContainText("5");
  await page.getByRole("button", { name: "Đơn nhập", exact: true }).click();
  await page.getByRole("button", { name: "PO-DEMO-003", exact: true }).click();
  await dialog.getByRole("button", { name: "Nhận hàng", exact: true }).click();
  await dialog.getByLabel("Thực nhận LNS217").fill("19");
  await dialog.getByRole("button", { name: "Xác nhận thực nhận" }).click();
  await expect(dialog.getByRole("alert")).toContainText("LNS217 đặt 20, nhận 19");
  await dialog.getByLabel("Thực nhận LNS217").fill("20");
  await dialog.getByRole("button", { name: "Xác nhận thực nhận" }).click();
  await dialog.getByRole("button", { name: "Mở phiếu nhập IN-DEMO-003" }).click();
  await expect(dialog.getByText("+20", { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Đóng", exact: true }).click();
  await page.getByRole("button", { name: "Tổng quan", exact: true }).click();
  await expect(page.getByTestId("low-stock-count")).toHaveText("1");
  await page.getByRole("button", { name: "Kho hàng", exact: true }).click();
  await expect(page.getByRole("row").filter({ hasText: "LNS217" })).toContainText("25");
  await page.getByRole("button", { name: "Lịch sử nhập xuất" }).click();
  await page.getByRole("textbox", { name: "Tìm số phiếu, đơn gốc hoặc SKU" }).fill("LNS217");
  await expect(page.getByRole("button", { name: "IN-DEMO-003", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "OUT-DEMO-010", exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("row").filter({ hasText: "LNS217" })).toContainText("25");
  console.log("PASS UAT shipment, short receipt, full receipt, ledger and reload");

  await page.getByRole("button", { name: "Đơn nhập", exact: true }).click();
  await page.getByRole("button", { name: "Tạo đơn nhập", exact: true }).click();
  await dialog.getByLabel("Nhà cung cấp").selectOption("SUP-DEMO-001");
  await dialog.getByLabel("Sản phẩm dòng 1").selectOption("LNS217");
  await dialog.getByLabel("Số lượng dòng 1").fill("3");
  await dialog.getByRole("button", { name: "Lưu đơn nhập" }).click();
  await expect(dialog.getByText("Nháp", { exact: true })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Xác nhận đặt hàng" })).toBeVisible();
  await dialog.getByRole("button", { name: "Đóng", exact: true }).click();

  await page.getByRole("button", { name: "Danh mục", exact: true }).click();
  await page.getByRole("button", { name: "Thêm sản phẩm" }).click();
  await dialog.getByLabel("SKU", { exact: true }).fill("UAT-IMAGE-01");
  await dialog.getByLabel("Tên sản phẩm").fill("Sản phẩm ảnh UAT");
  await dialog.getByLabel("Nhóm hàng").fill("UAT");
  await dialog.getByLabel("Quy cách").fill("320 ml × 24 lon");
  await dialog.getByLabel("Đơn giá (USD)").fill("23.00");
  await dialog.getByLabel("Ảnh sản phẩm", { exact: true }).setInputFiles("public/catalogue/LNS217.webp");
  await expect(dialog.getByRole("img", { name: "Xem trước ảnh sản phẩm" })).toBeVisible();
  await dialog.getByRole("button", { name: "Lưu sản phẩm" }).click();
  await expect(dialog).toHaveCount(0);
  const productPhoto = page.getByRole("img", { name: "Sản phẩm ảnh UAT", exact: true });
  await productPhoto.scrollIntoViewIfNeeded();
  await expect.poll(() => productPhoto.evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
  const firstPhoto = await productPhoto.getAttribute("src");
  assert.match(firstPhoto, /product-image/);
  const firstImage = await page.request.get(firstPhoto);
  assert.equal(firstImage.status(), 200);
  assert.equal(firstImage.headers()["content-type"], "image/webp");
  const firstBytes = await firstImage.body();
  await page.reload();
  await expect(productPhoto).toHaveAttribute("src", firstPhoto);
  await page.getByRole("button", { name: "Chi tiết UAT-IMAGE-01" }).click();
  await expect(dialog.getByRole("img", { name: "Xem trước ảnh sản phẩm" })).toHaveAttribute("src", firstPhoto);
  await dialog.getByLabel("Ảnh sản phẩm", { exact: true }).setInputFiles("public/catalogue/LNS246.webp");
  await dialog.getByRole("button", { name: "Lưu sản phẩm" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(productPhoto).not.toHaveAttribute("src", firstPhoto);
  const newPhoto = await productPhoto.getAttribute("src");
  const changedPhoto = await page.request.get(newPhoto);
  assert.equal(changedPhoto.status(), 200);
  assert.notDeepEqual(await changedPhoto.body(), firstBytes);
  await page.getByRole("button", { name: "Chi tiết UAT-IMAGE-01" }).click();
  await dialog.getByLabel("Quy cách").fill("330 ml × 24 lon");
  await dialog.getByRole("button", { name: "Lưu sản phẩm" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(productPhoto).toHaveAttribute("src", newPhoto);
  console.log("PASS updated guide, SKU column and search, draft purchase, image preview, upload, reload and replacement");

  const initial = await workspace();
  assert.equal(initial.sales.length, 14);
  assert.equal(initial.products.length, 13);
  assert.equal((await api.get(newPhoto)).status(), 404);
  const invalidPhoto = { type: "save_product", existing: false, sku: "INVALID-IMAGE", name: "Ảnh kiểm thử",
    category: "UAT", packaging: "1 thùng", stock_unit: "CARTON", unit_price_minor: 100, reorder_point: 0, is_active: true,
    image_base64: Buffer.from("invalid image").toString("base64") };
  await call(invalidPhoto, 422);
  assert.equal((await workspace()).products.length, 13);
  const originalImage = await readFile("public/catalogue/LNS259.webp");
  const catalogueProduct = initial.products.find(product => product.sku === "LNS259");
  const catalogueChange = await call({ ...catalogueProduct, type: "save_product", existing: true, image_base64: originalImage.toString("base64") });
  assert.match(catalogueChange.workspace.products.find(product => product.sku === "LNS259").image_version, /^[0-9a-f-]{36}$/);
  assert.equal(quantity(initial, "LNS217"), 7);
  assert.equal(initial.products.filter(p => p.on_hand <= p.reorder_point).length, 3);
  const walmartAction = create([row("17885508381", 1, 711)], "UAT Walmart", { channel: "MARKETPLACE", external_order_no: "WMT-TEST-ONE" });
  const sameRequest = randomUUID();
  const walmartA = await call(walmartAction, 200, sameRequest);
  const walmartB = await call(walmartAction, 200, sameRequest);
  assert.equal(walmartA.result.id, walmartB.result.id);
  await call(walmartAction, 409);
  const wmt = walmartA.result.id;
  await call({ type: "confirm_sale", order_no: wmt });
  const cancelled = await call({ type: "cancel_sale", order_no: wmt, reason: "Test hủy trước xuất" });
  assert.equal(cancelled.workspace.invoices.find(i => i.sales_order_no === wmt).status, "VOID");
  assert.equal(cancelled.workspace.stock.some(doc => doc.sales_order_no === wmt), false);

  const [orderA, orderB] = await Promise.all([
    call(create([row("LNS217", 6), row("LNS233", 1)], "UAT A")),
    call(create([row("LNS217", 6), row("LNS233", 1)], "UAT B")),
  ]);
  const orderIds = [orderA.result.id, orderB.result.id];
  for (const order_no of orderIds) await call({ type: "confirm_sale", order_no });
  const shipmentResponses = await Promise.all(orderIds.map(order_no =>
    api.post("/api/odm", { data: { request_id: randomUUID(), action: { type: "ship_sale", order_no, approved_by: "Kelvin" } } })));
  assert.deepEqual(shipmentResponses.map(response => response.status()).sort(), [200, 409]);
  const shipped = await workspace();
  assert.equal(quantity(shipped, "LNS217"), 1);
  assert.equal(quantity(shipped, "LNS233"), quantity(initial, "LNS233") - 1);
  assert.equal(shipped.stock.filter(doc => orderIds.includes(doc.sales_order_no)).length, 1);
  const shippedOrder = shipped.sales.find(o => orderIds.includes(o.order_no) && o.status === "SHIPPED");
  await call({ type: "ship_sale", order_no: shippedOrder.order_no, approved_by: "Kelvin" });
  assert.equal(quantity(await workspace(), "LNS217"), 1);

  const purchase = await call({ type: "save_purchase", supplier_code: initial.suppliers[0].supplier_code, items: [{ sku: "LNS217", quantity: 20 }] });
  await call({ type: "place_purchase", order_no: purchase.result.id });
  assert.equal(quantity(await workspace(), "LNS217"), 1);
  const receiving = { type: "receive_purchase", order_no: purchase.result.id, approved_by: "Kelvin", items: [{ sku: "LNS217", quantity: 20 }] };
  await call(receiving);
  await call(receiving);
  assert.equal(quantity(await workspace(), "LNS217"), 21);
  console.log("PASS isolated seed, duplicate Walmart and retry, void, inventory race and full purchase lifecycle");

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, deviceScaleFactor: 1, hasTouch: true });
  await mobile.goto(baseURL);
  await expect(mobile.getByTestId("low-stock-count")).toHaveText("3");
  const width = await mobile.evaluate(() => ({ actual: document.documentElement.scrollWidth, viewport: window.innerWidth }));
  assert.equal(width.actual, width.viewport);
  await mobile.screenshot({ path: output + "/mobile.png", fullPage: true });
  await mobile.close();
  assert.deepEqual(consoleErrors, []);
  console.log("PASS 390px viewport and no uncaught browser errors");
} finally {
  await api.dispose();
  await browser.close();
}
