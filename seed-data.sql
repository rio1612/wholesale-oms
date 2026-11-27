-- Dữ liệu UAT cho SDL ODM. Chạy bằng PostgreSQL hoặc Supabase SQL Editor.
-- Script tạo schema odm_demo và nạp dữ liệu trong một transaction.
-- Khi chạy lại cùng phiên bản seed, các giao dịch đã tồn tại được giữ nguyên.
-- Tra tồn: SELECT * FROM odm_demo.low_stock_alerts ORDER BY sku;
-- Tra hóa đơn: SELECT * FROM odm_demo.invoice_totals ORDER BY invoice_no;
-- Giá tính theo cent USD. stock_movements là sổ nhập xuất có dấu.

BEGIN;

CREATE SCHEMA IF NOT EXISTS odm_demo;

CREATE TABLE IF NOT EXISTS odm_demo.seed_runs (
    dataset_id text PRIMARY KEY,
    warehouse_code text NOT NULL,
    warehouse_name text NOT NULL,
    loaded_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS odm_demo.products (
    sku text PRIMARY KEY,
    name text NOT NULL,
    name_en text NOT NULL,
    brand text,
    category text NOT NULL,
    packaging text NOT NULL,
    stock_unit text NOT NULL CHECK (stock_unit IN ('CARTON', 'PACK')),
    unit_price_minor integer NOT NULL CHECK (unit_price_minor >= 0),
    reorder_point integer NOT NULL CHECK (reorder_point >= 0),
    is_active boolean NOT NULL DEFAULT true,
    source_page integer,
    price_source text NOT NULL CHECK (price_source IN ('CATALOGUE', 'DEMO'))
);

CREATE TABLE IF NOT EXISTS odm_demo.suppliers (
    supplier_code text PRIMARY KEY,
    name text NOT NULL
);

CREATE TABLE IF NOT EXISTS odm_demo.sales_orders (
    order_no text PRIMARY KEY,
    channel text NOT NULL CHECK (channel IN ('WHOLESALE', 'MARKETPLACE')),
    marketplace text,
    external_order_no text,
    customer_name text NOT NULL,
    placed_on date NOT NULL,
    status text NOT NULL CHECK (status IN ('DRAFT', 'AWAITING_SHIPMENT', 'SHIPPED', 'CANCELLED')),
    currency text NOT NULL CHECK (length(currency) = 3),
    cancellation_reason text,
    source_page integer,
    UNIQUE (marketplace, external_order_no),
    CHECK (
        (channel = 'MARKETPLACE' AND marketplace IS NOT NULL AND external_order_no IS NOT NULL
            AND btrim(marketplace) <> '' AND btrim(external_order_no) <> '')
        OR (channel = 'WHOLESALE' AND marketplace IS NULL AND external_order_no IS NULL)
    ),
    CHECK ((status = 'CANCELLED') = (cancellation_reason IS NOT NULL))
);

CREATE TABLE IF NOT EXISTS odm_demo.sales_order_items (
    order_no text NOT NULL REFERENCES odm_demo.sales_orders,
    line_no integer NOT NULL CHECK (line_no > 0),
    sku text NOT NULL REFERENCES odm_demo.products,
    product_name text NOT NULL,
    stock_unit text NOT NULL,
    quantity integer NOT NULL CHECK (quantity > 0),
    unit_price_minor integer NOT NULL CHECK (unit_price_minor >= 0),
    PRIMARY KEY (order_no, line_no)
);

CREATE TABLE IF NOT EXISTS odm_demo.invoices (
    invoice_no text PRIMARY KEY,
    sales_order_no text NOT NULL UNIQUE REFERENCES odm_demo.sales_orders,
    issued_on date NOT NULL,
    status text NOT NULL CHECK (status IN ('ISSUED', 'VOID')),
    voided_on date,
    CHECK ((status = 'VOID') = (voided_on IS NOT NULL)),
    CHECK (voided_on IS NULL OR voided_on >= issued_on)
);

CREATE TABLE IF NOT EXISTS odm_demo.purchase_orders (
    order_no text PRIMARY KEY,
    supplier_code text NOT NULL REFERENCES odm_demo.suppliers,
    created_on date NOT NULL,
    expected_on date,
    status text NOT NULL CHECK (status IN ('DRAFT', 'ORDERED', 'RECEIVED', 'CANCELLED')),
    CHECK (expected_on IS NULL OR expected_on >= created_on)
);

CREATE TABLE IF NOT EXISTS odm_demo.purchase_order_items (
    order_no text NOT NULL REFERENCES odm_demo.purchase_orders,
    sku text NOT NULL REFERENCES odm_demo.products,
    quantity integer NOT NULL CHECK (quantity > 0),
    PRIMARY KEY (order_no, sku)
);

CREATE TABLE IF NOT EXISTS odm_demo.stock_documents (
    document_no text PRIMARY KEY,
    document_type text NOT NULL CHECK (document_type IN ('OPENING', 'SHIPMENT', 'RECEIPT')),
    posted_on date NOT NULL,
    approved_by text NOT NULL CHECK (btrim(approved_by) <> ''),
    sales_order_no text UNIQUE REFERENCES odm_demo.sales_orders,
    purchase_order_no text UNIQUE REFERENCES odm_demo.purchase_orders,
    CHECK (
        (document_type = 'OPENING' AND sales_order_no IS NULL AND purchase_order_no IS NULL)
        OR (document_type = 'SHIPMENT' AND sales_order_no IS NOT NULL AND purchase_order_no IS NULL)
        OR (document_type = 'RECEIPT' AND sales_order_no IS NULL AND purchase_order_no IS NOT NULL)
    )
);

CREATE TABLE IF NOT EXISTS odm_demo.stock_movements (
    document_no text NOT NULL REFERENCES odm_demo.stock_documents,
    sku text NOT NULL REFERENCES odm_demo.products,
    quantity_delta integer NOT NULL CHECK (quantity_delta <> 0),
    PRIMARY KEY (document_no, sku)
);

CREATE OR REPLACE VIEW odm_demo.inventory_balances AS
WITH posted AS (
    SELECT sku, sum(quantity_delta) AS quantity
    FROM odm_demo.stock_movements
    GROUP BY sku
),
inbound AS (
    SELECT item.sku, sum(item.quantity) AS quantity
    FROM odm_demo.purchase_order_items AS item
    JOIN odm_demo.purchase_orders AS po USING (order_no)
    WHERE po.status = 'ORDERED'
    GROUP BY item.sku
)
SELECT product.sku, product.name, product.stock_unit, product.is_active,
       coalesce(posted.quantity, 0) AS on_hand, product.reorder_point,
       coalesce(inbound.quantity, 0) AS on_order
FROM odm_demo.products AS product
LEFT JOIN posted USING (sku)
LEFT JOIN inbound USING (sku);

CREATE OR REPLACE VIEW odm_demo.low_stock_alerts AS
SELECT sku, name, stock_unit, on_hand, reorder_point, on_order
FROM odm_demo.inventory_balances
WHERE is_active AND on_hand <= reorder_point;

CREATE OR REPLACE VIEW odm_demo.invoice_totals AS
SELECT inv.invoice_no, inv.sales_order_no, inv.issued_on, inv.status, inv.voided_on,
       so.customer_name, so.channel, so.currency,
       sum(item.quantity::bigint * item.unit_price_minor) AS total_minor
FROM odm_demo.invoices AS inv
JOIN odm_demo.sales_orders AS so ON so.order_no = inv.sales_order_no
JOIN odm_demo.sales_order_items AS item ON item.order_no = so.order_no
GROUP BY inv.invoice_no, inv.sales_order_no, inv.issued_on, inv.status, inv.voided_on,
         so.customer_name, so.channel, so.currency;

DO $load_seed$
DECLARE
    fixture jsonb := $seed_json$
{
  "dataset_id": "sdl-odm-uat-v1",
  "currency": "USD",
  "warehouse": {
    "warehouse_code": "MAIN",
    "name": "Kho trung tâm (Demo)"
  },
  "source_notes": [
    "Catalogue trang 5 cung cấp 12 SKU, tên, thương hiệu, quy cách và giá; đơn vị tồn CARTON được chọn cho bản demo.",
    "Invoice Walmart trang 3 cung cấp mã đơn, tên khách, ngày đặt, mã hàng và số lượng cho SO-DEMO-001. Giá Oatmeal, số invoice và ngày xuất là dữ liệu minh họa.",
    "Tên người duyệt Kelvin lấy từ mẫu phiếu kho trang 4. Số lượng tồn, các phiếu kho và các giao dịch còn lại là dữ liệu minh họa.",
    "Tất cả giá dùng đơn vị cent USD. Tồn được tính từ stock_documents.items.quantity_delta; cảnh báo khi tồn thực tế nhỏ hơn hoặc bằng reorder_point."
  ],
  "products": [
    {
      "sku": "LNS217",
      "name": "Nước mát Sài Gòn",
      "name_en": "Cooling Herbal Tea",
      "brand": "Color Man",
      "category": "Đồ uống",
      "packaging": "320 ml × 24 lon",
      "stock_unit": "CARTON",
      "unit_price_minor": 2400,
      "reorder_point": 10,
      "is_active": true,
      "source_page": 5,
      "price_source": "CATALOGUE"
    },
    {
      "sku": "LNS233",
      "name": "Trà sữa trân châu tươi Hillway",
      "name_en": "Hillway Okinawa Milk Tea Fresh Pearl Cup",
      "brand": "Hillway",
      "category": "Đồ uống",
      "packaging": "70 g × 48 ly",
      "stock_unit": "CARTON",
      "unit_price_minor": 8112,
      "reorder_point": 8,
      "is_active": true,
      "source_page": 5,
      "price_source": "CATALOGUE"
    },
    {
      "sku": "LNS_F2003",
      "name": "Trà cốm gừng đông trùng hạ thảo",
      "name_en": "Ginger & Cordyceps Tea",
      "brand": "Hoàng Linh Biotech",
      "category": "Trà và quà tặng",
      "packaging": "20 stick × 35 hộp",
      "stock_unit": "CARTON",
      "unit_price_minor": 19915,
      "reorder_point": 4,
      "is_active": true,
      "source_page": 5,
      "price_source": "CATALOGUE"
    },
    {
      "sku": "LNS_F2014",
      "name": "Hồng sâm linh chi táo đỏ Hàn Quốc (5 hộp nhỏ)",
      "name_en": "Jujube & Ginseng Extract Stick Geaumsang Korea",
      "brand": "Jayon Tree",
      "category": "Trà và quà tặng",
      "packaging": "5 hộp nhỏ (30 stick) × 10 bộ",
      "stock_unit": "CARTON",
      "unit_price_minor": 25290,
      "reorder_point": 4,
      "is_active": true,
      "source_page": 5,
      "price_source": "CATALOGUE"
    },
    {
      "sku": "LNS_F2015",
      "name": "Hồng sâm linh chi táo đỏ Hàn Quốc (2 hộp nhỏ)",
      "name_en": "Jujube & Ginseng Extract Stick Geaumsang Korea",
      "brand": "Jayon Tree",
      "category": "Trà và quà tặng",
      "packaging": "2 hộp nhỏ (12 stick) × 10 bộ",
      "stock_unit": "CARTON",
      "unit_price_minor": 11690,
      "reorder_point": 4,
      "is_active": true,
      "source_page": 5,
      "price_source": "CATALOGUE"
    },
    {
      "sku": "LNS269",
      "name": "Thạch collagen táo đỏ (15 gói)",
      "name_en": "Collagen Jujube Jelly Stick Korea (15 Sticks)",
      "brand": "Jayon Tree",
      "category": "Bánh và đồ ăn nhẹ",
      "packaging": "15 stick × 30 hộp",
      "stock_unit": "CARTON",
      "unit_price_minor": 28470,
      "reorder_point": 4,
      "is_active": true,
      "source_page": 5,
      "price_source": "CATALOGUE"
    },
    {
      "sku": "LNS259",
      "name": "Nui thẳng cao cấp Meizan 400 g",
      "name_en": "Meizan Macaroni Long Tube",
      "brand": "Meizan",
      "category": "Mì, bún và nui",
      "packaging": "400 g × 12 gói",
      "stock_unit": "CARTON",
      "unit_price_minor": 3588,
      "reorder_point": 8,
      "is_active": true,
      "source_page": 5,
      "price_source": "CATALOGUE"
    },
    {
      "sku": "LNS260",
      "name": "Bún tươi Meizan 300 g",
      "name_en": "Meizan Rice Vermicelli",
      "brand": "Meizan",
      "category": "Mì, bún và nui",
      "packaging": "300 g × 24 gói",
      "stock_unit": "CARTON",
      "unit_price_minor": 3256,
      "reorder_point": 8,
      "is_active": true,
      "source_page": 5,
      "price_source": "CATALOGUE"
    },
    {
      "sku": "LNS264",
      "name": "Mì trứng cao cấp sợi nhỏ Meizan 500 g",
      "name_en": "Meizan Thin Round Egg Noodle",
      "brand": "Meizan",
      "category": "Mì, bún và nui",
      "packaging": "500 g × 12 gói",
      "stock_unit": "CARTON",
      "unit_price_minor": 3588,
      "reorder_point": 6,
      "is_active": true,
      "source_page": 5,
      "price_source": "CATALOGUE"
    },
    {
      "sku": "LNS274",
      "name": "Bột chiên giòn Meizan 1 kg",
      "name_en": "Meizan Tempura Crispy Frying Mix 1 kg",
      "brand": "Meizan",
      "category": "Bột và gia vị",
      "packaging": "1 kg × 10 gói",
      "stock_unit": "CARTON",
      "unit_price_minor": 3690,
      "reorder_point": 6,
      "is_active": true,
      "source_page": 5,
      "price_source": "CATALOGUE"
    },
    {
      "sku": "LNS246",
      "name": "Tương ớt Sriracha Nam Dương 830 g",
      "name_en": "Sriracha Chilli Sauce 830 g (29.27 oz)",
      "brand": "Nam Dương",
      "category": "Bột và gia vị",
      "packaging": "830 g (29,27 oz) × 12 chai",
      "stock_unit": "CARTON",
      "unit_price_minor": 4788,
      "reorder_point": 8,
      "is_active": true,
      "source_page": 5,
      "price_source": "CATALOGUE"
    },
    {
      "sku": "LNS247",
      "name": "Tương ớt Sriracha Nam Dương 480 g",
      "name_en": "Sriracha Chilli Sauce 480 g (16.93 oz)",
      "brand": "Nam Dương",
      "category": "Bột và gia vị",
      "packaging": "480 g (16,93 oz) × 12 chai",
      "stock_unit": "CARTON",
      "unit_price_minor": 2988,
      "reorder_point": 5,
      "is_active": true,
      "source_page": 5,
      "price_source": "CATALOGUE"
    },
    {
      "sku": "17885508381",
      "name": "Oatmeal Mini Bite 250 g",
      "name_en": "OATMEAL MINI BITE 250GR",
      "brand": null,
      "category": "Bánh và đồ ăn nhẹ",
      "packaging": "250 g/gói",
      "stock_unit": "PACK",
      "unit_price_minor": 711,
      "reorder_point": 5,
      "is_active": true,
      "source_page": 3,
      "price_source": "DEMO"
    }
  ],
  "suppliers": [
    {
      "supplier_code": "SUP-DEMO-001",
      "name": "Pacific Pantry Supply (Demo)"
    },
    {
      "supplier_code": "SUP-DEMO-002",
      "name": "Lone Star Food Distribution (Demo)"
    },
    {
      "supplier_code": "SUP-DEMO-003",
      "name": "East Bay Specialty Imports (Demo)"
    }
  ],
  "sales_orders": [
    {
      "order_no": "SO-DEMO-001",
      "channel": "MARKETPLACE",
      "marketplace": "Walmart Marketplace",
      "external_order_no": "200013751032753",
      "customer_name": "Elizabeth Lopez",
      "placed_on": "2025-09-26",
      "status": "SHIPPED",
      "cancellation_reason": null,
      "source_page": 3,
      "items": [
        { "sku": "17885508381", "quantity": 1, "unit_price_minor": 711 }
      ],
      "invoice": {
        "invoice_no": "INV-DEMO-001",
        "issued_on": "2025-09-26",
        "status": "ISSUED",
        "voided_on": null
      }
    },
    {
      "order_no": "SO-DEMO-002",
      "channel": "WHOLESALE",
      "marketplace": null,
      "external_order_no": null,
      "customer_name": "North Harbor Asian Market (Demo)",
      "placed_on": "2026-11-20",
      "status": "SHIPPED",
      "cancellation_reason": null,
      "source_page": null,
      "items": [
        { "sku": "LNS217", "quantity": 12, "unit_price_minor": 2400 },
        { "sku": "LNS259", "quantity": 6, "unit_price_minor": 3588 },
        { "sku": "LNS260", "quantity": 4, "unit_price_minor": 3256 }
      ],
      "invoice": {
        "invoice_no": "INV-DEMO-002",
        "issued_on": "2026-11-20",
        "status": "ISSUED",
        "voided_on": null
      }
    },
    {
      "order_no": "SO-DEMO-003",
      "channel": "MARKETPLACE",
      "marketplace": "Walmart Marketplace",
      "external_order_no": "WMT-DEMO-003",
      "customer_name": "Alex Parker (Demo)",
      "placed_on": "2026-11-20",
      "status": "SHIPPED",
      "cancellation_reason": null,
      "source_page": null,
      "items": [
        { "sku": "LNS233", "quantity": 1, "unit_price_minor": 8112 },
        { "sku": "17885508381", "quantity": 2, "unit_price_minor": 711 }
      ],
      "invoice": {
        "invoice_no": "INV-DEMO-003",
        "issued_on": "2026-11-20",
        "status": "ISSUED",
        "voided_on": null
      }
    },
    {
      "order_no": "SO-DEMO-004",
      "channel": "WHOLESALE",
      "marketplace": null,
      "external_order_no": null,
      "customer_name": "Bayou Pantry Wholesale (Demo)",
      "placed_on": "2026-11-21",
      "status": "SHIPPED",
      "cancellation_reason": null,
      "source_page": null,
      "items": [
        { "sku": "LNS233", "quantity": 6, "unit_price_minor": 8112 },
        { "sku": "LNS_F2003", "quantity": 3, "unit_price_minor": 19915 },
        { "sku": "LNS264", "quantity": 7, "unit_price_minor": 3588 }
      ],
      "invoice": {
        "invoice_no": "INV-DEMO-004",
        "issued_on": "2026-11-21",
        "status": "ISSUED",
        "voided_on": null
      }
    },
    {
      "order_no": "SO-DEMO-005",
      "channel": "MARKETPLACE",
      "marketplace": "Walmart Marketplace",
      "external_order_no": "WMT-DEMO-005",
      "customer_name": "Maya Reed (Demo)",
      "placed_on": "2026-11-21",
      "status": "SHIPPED",
      "cancellation_reason": null,
      "source_page": null,
      "items": [
        { "sku": "LNS217", "quantity": 5, "unit_price_minor": 2400 },
        { "sku": "LNS_F2015", "quantity": 3, "unit_price_minor": 11690 },
        { "sku": "17885508381", "quantity": 1, "unit_price_minor": 711 }
      ],
      "invoice": {
        "invoice_no": "INV-DEMO-005",
        "issued_on": "2026-11-21",
        "status": "ISSUED",
        "voided_on": null
      }
    },
    {
      "order_no": "SO-DEMO-006",
      "channel": "WHOLESALE",
      "marketplace": null,
      "external_order_no": null,
      "customer_name": "Saigon Corner Grocery (Demo)",
      "placed_on": "2026-11-22",
      "status": "SHIPPED",
      "cancellation_reason": null,
      "source_page": null,
      "items": [
        { "sku": "LNS246", "quantity": 8, "unit_price_minor": 4788 },
        { "sku": "LNS247", "quantity": 9, "unit_price_minor": 2988 },
        { "sku": "LNS274", "quantity": 4, "unit_price_minor": 3690 }
      ],
      "invoice": {
        "invoice_no": "INV-DEMO-006",
        "issued_on": "2026-11-22",
        "status": "ISSUED",
        "voided_on": null
      }
    },
    {
      "order_no": "SO-DEMO-007",
      "channel": "MARKETPLACE",
      "marketplace": "Walmart Marketplace",
      "external_order_no": "WMT-DEMO-007",
      "customer_name": "Jordan Lee (Demo)",
      "placed_on": "2026-11-23",
      "status": "SHIPPED",
      "cancellation_reason": null,
      "source_page": null,
      "items": [
        { "sku": "LNS_F2014", "quantity": 2, "unit_price_minor": 25290 },
        { "sku": "LNS269", "quantity": 2, "unit_price_minor": 28470 }
      ],
      "invoice": {
        "invoice_no": "INV-DEMO-007",
        "issued_on": "2026-11-23",
        "status": "ISSUED",
        "voided_on": null
      }
    },
    {
      "order_no": "SO-DEMO-008",
      "channel": "WHOLESALE",
      "marketplace": null,
      "external_order_no": null,
      "customer_name": "Sunrise Food Mart (Demo)",
      "placed_on": "2026-11-24",
      "status": "SHIPPED",
      "cancellation_reason": null,
      "source_page": null,
      "items": [
        { "sku": "LNS246", "quantity": 5, "unit_price_minor": 4788 },
        { "sku": "LNS259", "quantity": 3, "unit_price_minor": 3588 },
        { "sku": "LNS260", "quantity": 5, "unit_price_minor": 3256 }
      ],
      "invoice": {
        "invoice_no": "INV-DEMO-008",
        "issued_on": "2026-11-24",
        "status": "ISSUED",
        "voided_on": null
      }
    },
    {
      "order_no": "SO-DEMO-009",
      "channel": "MARKETPLACE",
      "marketplace": "Walmart Marketplace",
      "external_order_no": "WMT-DEMO-009",
      "customer_name": "Taylor Nguyen (Demo)",
      "placed_on": "2026-11-25",
      "status": "AWAITING_SHIPMENT",
      "cancellation_reason": null,
      "source_page": null,
      "items": [
        { "sku": "LNS247", "quantity": 1, "unit_price_minor": 2988 }
      ],
      "invoice": {
        "invoice_no": "INV-DEMO-009",
        "issued_on": "2026-11-25",
        "status": "ISSUED",
        "voided_on": null
      }
    },
    {
      "order_no": "SO-DEMO-010",
      "channel": "WHOLESALE",
      "marketplace": null,
      "external_order_no": null,
      "customer_name": "North Harbor Asian Market (Demo)",
      "placed_on": "2026-11-25",
      "status": "AWAITING_SHIPMENT",
      "cancellation_reason": null,
      "source_page": null,
      "items": [
        { "sku": "LNS217", "quantity": 2, "unit_price_minor": 2400 },
        { "sku": "LNS259", "quantity": 1, "unit_price_minor": 3588 }
      ],
      "invoice": {
        "invoice_no": "INV-DEMO-010",
        "issued_on": "2026-11-25",
        "status": "ISSUED",
        "voided_on": null
      }
    },
    {
      "order_no": "SO-DEMO-011",
      "channel": "MARKETPLACE",
      "marketplace": "Walmart Marketplace",
      "external_order_no": "WMT-DEMO-011",
      "customer_name": "Casey Morgan (Demo)",
      "placed_on": "2026-11-26",
      "status": "AWAITING_SHIPMENT",
      "cancellation_reason": null,
      "source_page": null,
      "items": [
        { "sku": "17885508381", "quantity": 3, "unit_price_minor": 711 },
        { "sku": "LNS233", "quantity": 1, "unit_price_minor": 8112 }
      ],
      "invoice": {
        "invoice_no": "INV-DEMO-011",
        "issued_on": "2026-11-26",
        "status": "ISSUED",
        "voided_on": null
      }
    },
    {
      "order_no": "SO-DEMO-012",
      "channel": "WHOLESALE",
      "marketplace": null,
      "external_order_no": null,
      "customer_name": "Bayou Pantry Wholesale (Demo)",
      "placed_on": "2026-11-26",
      "status": "AWAITING_SHIPMENT",
      "cancellation_reason": null,
      "source_page": null,
      "items": [
        { "sku": "LNS264", "quantity": 4, "unit_price_minor": 3588 },
        { "sku": "LNS274", "quantity": 6, "unit_price_minor": 3690 }
      ],
      "invoice": {
        "invoice_no": "INV-DEMO-012",
        "issued_on": "2026-11-26",
        "status": "ISSUED",
        "voided_on": null
      }
    },
    {
      "order_no": "SO-DEMO-013",
      "channel": "MARKETPLACE",
      "marketplace": "Walmart Marketplace",
      "external_order_no": "WMT-DEMO-013",
      "customer_name": "Jamie Brooks (Demo)",
      "placed_on": "2026-11-26",
      "status": "CANCELLED",
      "cancellation_reason": "Khách yêu cầu hủy trước khi xuất.",
      "source_page": null,
      "items": [
        { "sku": "17885508381", "quantity": 2, "unit_price_minor": 711 },
        { "sku": "LNS217", "quantity": 1, "unit_price_minor": 2400 }
      ],
      "invoice": {
        "invoice_no": "INV-DEMO-013",
        "issued_on": "2026-11-26",
        "status": "VOID",
        "voided_on": "2026-11-26"
      }
    },
    {
      "order_no": "SO-DEMO-014",
      "channel": "WHOLESALE",
      "marketplace": null,
      "external_order_no": null,
      "customer_name": "Green Bridge Market (Demo)",
      "placed_on": "2026-11-27",
      "status": "DRAFT",
      "cancellation_reason": null,
      "source_page": null,
      "items": [
        { "sku": "LNS_F2003", "quantity": 2, "unit_price_minor": 19915 },
        { "sku": "LNS260", "quantity": 6, "unit_price_minor": 3256 }
      ],
      "invoice": null
    }
  ],
  "purchase_orders": [
    {
      "order_no": "PO-DEMO-001",
      "supplier_code": "SUP-DEMO-001",
      "created_on": "2026-11-19",
      "expected_on": "2026-11-21",
      "status": "RECEIVED",
      "items": [
        { "sku": "LNS233", "quantity": 12 },
        { "sku": "LNS259", "quantity": 18 }
      ]
    },
    {
      "order_no": "PO-DEMO-002",
      "supplier_code": "SUP-DEMO-002",
      "created_on": "2026-11-21",
      "expected_on": "2026-11-23",
      "status": "RECEIVED",
      "items": [
        { "sku": "LNS260", "quantity": 24 }
      ]
    },
    {
      "order_no": "PO-DEMO-003",
      "supplier_code": "SUP-DEMO-003",
      "created_on": "2026-11-26",
      "expected_on": "2026-11-28",
      "status": "ORDERED",
      "items": [
        { "sku": "LNS217", "quantity": 20 },
        { "sku": "LNS246", "quantity": 16 }
      ]
    },
    {
      "order_no": "PO-DEMO-004",
      "supplier_code": "SUP-DEMO-002",
      "created_on": "2026-11-27",
      "expected_on": null,
      "status": "DRAFT",
      "items": [
        { "sku": "LNS247", "quantity": 12 }
      ]
    }
  ],
  "stock_documents": [
    {
      "document_no": "OPEN-DEMO-001",
      "document_type": "OPENING",
      "posted_on": "2025-09-01",
      "approved_by": "Kelvin",
      "sales_order_no": null,
      "purchase_order_no": null,
      "items": [
        { "sku": "LNS217", "quantity_delta": 24 },
        { "sku": "LNS233", "quantity_delta": 30 },
        { "sku": "LNS_F2003", "quantity_delta": 16 },
        { "sku": "LNS_F2014", "quantity_delta": 14 },
        { "sku": "LNS_F2015", "quantity_delta": 15 },
        { "sku": "LNS269", "quantity_delta": 13 },
        { "sku": "LNS259", "quantity_delta": 28 },
        { "sku": "LNS260", "quantity_delta": 36 },
        { "sku": "LNS264", "quantity_delta": 26 },
        { "sku": "LNS274", "quantity_delta": 20 },
        { "sku": "LNS246", "quantity_delta": 20 },
        { "sku": "LNS247", "quantity_delta": 14 },
        { "sku": "17885508381", "quantity_delta": 24 }
      ]
    },
    {
      "document_no": "OUT-DEMO-001",
      "document_type": "SHIPMENT",
      "posted_on": "2025-09-27",
      "approved_by": "Kelvin",
      "sales_order_no": "SO-DEMO-001",
      "purchase_order_no": null,
      "items": [
        { "sku": "17885508381", "quantity_delta": -1 }
      ]
    },
    {
      "document_no": "IN-DEMO-001",
      "document_type": "RECEIPT",
      "posted_on": "2026-11-21",
      "approved_by": "Kelvin",
      "sales_order_no": null,
      "purchase_order_no": "PO-DEMO-001",
      "items": [
        { "sku": "LNS233", "quantity_delta": 12 },
        { "sku": "LNS259", "quantity_delta": 18 }
      ]
    },
    {
      "document_no": "OUT-DEMO-002",
      "document_type": "SHIPMENT",
      "posted_on": "2026-11-21",
      "approved_by": "Kelvin",
      "sales_order_no": "SO-DEMO-002",
      "purchase_order_no": null,
      "items": [
        { "sku": "LNS217", "quantity_delta": -12 },
        { "sku": "LNS259", "quantity_delta": -6 },
        { "sku": "LNS260", "quantity_delta": -4 }
      ]
    },
    {
      "document_no": "OUT-DEMO-003",
      "document_type": "SHIPMENT",
      "posted_on": "2026-11-21",
      "approved_by": "Kelvin",
      "sales_order_no": "SO-DEMO-003",
      "purchase_order_no": null,
      "items": [
        { "sku": "LNS233", "quantity_delta": -1 },
        { "sku": "17885508381", "quantity_delta": -2 }
      ]
    },
    {
      "document_no": "OUT-DEMO-004",
      "document_type": "SHIPMENT",
      "posted_on": "2026-11-22",
      "approved_by": "Kelvin",
      "sales_order_no": "SO-DEMO-004",
      "purchase_order_no": null,
      "items": [
        { "sku": "LNS233", "quantity_delta": -6 },
        { "sku": "LNS_F2003", "quantity_delta": -3 },
        { "sku": "LNS264", "quantity_delta": -7 }
      ]
    },
    {
      "document_no": "OUT-DEMO-005",
      "document_type": "SHIPMENT",
      "posted_on": "2026-11-22",
      "approved_by": "Kelvin",
      "sales_order_no": "SO-DEMO-005",
      "purchase_order_no": null,
      "items": [
        { "sku": "LNS217", "quantity_delta": -5 },
        { "sku": "LNS_F2015", "quantity_delta": -3 },
        { "sku": "17885508381", "quantity_delta": -1 }
      ]
    },
    {
      "document_no": "IN-DEMO-002",
      "document_type": "RECEIPT",
      "posted_on": "2026-11-23",
      "approved_by": "Kelvin",
      "sales_order_no": null,
      "purchase_order_no": "PO-DEMO-002",
      "items": [
        { "sku": "LNS260", "quantity_delta": 24 }
      ]
    },
    {
      "document_no": "OUT-DEMO-006",
      "document_type": "SHIPMENT",
      "posted_on": "2026-11-23",
      "approved_by": "Kelvin",
      "sales_order_no": "SO-DEMO-006",
      "purchase_order_no": null,
      "items": [
        { "sku": "LNS246", "quantity_delta": -8 },
        { "sku": "LNS247", "quantity_delta": -9 },
        { "sku": "LNS274", "quantity_delta": -4 }
      ]
    },
    {
      "document_no": "OUT-DEMO-007",
      "document_type": "SHIPMENT",
      "posted_on": "2026-11-24",
      "approved_by": "Kelvin",
      "sales_order_no": "SO-DEMO-007",
      "purchase_order_no": null,
      "items": [
        { "sku": "LNS_F2014", "quantity_delta": -2 },
        { "sku": "LNS269", "quantity_delta": -2 }
      ]
    },
    {
      "document_no": "OUT-DEMO-008",
      "document_type": "SHIPMENT",
      "posted_on": "2026-11-25",
      "approved_by": "Kelvin",
      "sales_order_no": "SO-DEMO-008",
      "purchase_order_no": null,
      "items": [
        { "sku": "LNS246", "quantity_delta": -5 },
        { "sku": "LNS259", "quantity_delta": -3 },
        { "sku": "LNS260", "quantity_delta": -5 }
      ]
    }
  ],
  "uat": {
    "initial_low_stock": [
      {
        "sku": "LNS217",
        "on_hand": 7,
        "reorder_point": 10,
        "on_order": 20
      },
      {
        "sku": "LNS246",
        "on_hand": 7,
        "reorder_point": 8,
        "on_order": 16
      },
      {
        "sku": "LNS247",
        "on_hand": 5,
        "reorder_point": 5,
        "on_order": 0
      }
    ],
    "suggested_sales_order_no": "SO-DEMO-010",
    "suggested_purchase_order_no": "PO-DEMO-003",
    "expected_after_ship_then_receive": [
      {
        "sku": "LNS217",
        "on_hand": 25
      },
      {
        "sku": "LNS246",
        "on_hand": 23
      },
      {
        "sku": "LNS259",
        "on_hand": 36
      },
      {
        "sku": "LNS247",
        "on_hand": 5
      }
    ]
  }
}
$seed_json$::jsonb;
BEGIN
    INSERT INTO odm_demo.seed_runs (dataset_id, warehouse_code, warehouse_name)
    VALUES (
        fixture->>'dataset_id',
        fixture->'warehouse'->>'warehouse_code',
        fixture->'warehouse'->>'name'
    )
    ON CONFLICT (dataset_id) DO NOTHING;

    IF NOT FOUND THEN
        RETURN;
    END IF;

    INSERT INTO odm_demo.products (
        sku, name, name_en, brand, category, packaging, stock_unit,
        unit_price_minor, reorder_point, is_active, source_page, price_source
    )
    SELECT sku, name, name_en, brand, category, packaging, stock_unit,
           unit_price_minor, reorder_point, is_active, source_page, price_source
    FROM jsonb_to_recordset(fixture->'products') AS product(
        sku text, name text, name_en text, brand text, category text, packaging text,
        stock_unit text, unit_price_minor integer, reorder_point integer, is_active boolean,
        source_page integer, price_source text
    );

    INSERT INTO odm_demo.suppliers (supplier_code, name)
    SELECT supplier_code, name
    FROM jsonb_to_recordset(fixture->'suppliers') AS supplier(supplier_code text, name text);

    INSERT INTO odm_demo.sales_orders (
        order_no, channel, marketplace, external_order_no, customer_name, placed_on,
        status, currency, cancellation_reason, source_page
    )
    SELECT order_no, channel, marketplace, external_order_no, customer_name, placed_on,
           status, fixture->>'currency', cancellation_reason, source_page
    FROM jsonb_to_recordset(fixture->'sales_orders') AS so(
        order_no text, channel text, marketplace text, external_order_no text,
        customer_name text, placed_on date, status text, cancellation_reason text, source_page integer
    );

    INSERT INTO odm_demo.sales_order_items (
        order_no, line_no, sku, product_name, stock_unit, quantity, unit_price_minor
    )
    SELECT so.value->>'order_no', item.line_no::integer, item.value->>'sku', product.name,
           product.stock_unit, (item.value->>'quantity')::integer,
           (item.value->>'unit_price_minor')::integer
    FROM jsonb_array_elements(fixture->'sales_orders') AS so(value)
    CROSS JOIN LATERAL jsonb_array_elements(so.value->'items') WITH ORDINALITY AS item(value, line_no)
    LEFT JOIN odm_demo.products AS product ON product.sku = item.value->>'sku';

    INSERT INTO odm_demo.invoices (invoice_no, sales_order_no, issued_on, status, voided_on)
    SELECT inv.invoice_no, so.order_no, inv.issued_on, inv.status, inv.voided_on
    FROM jsonb_to_recordset(fixture->'sales_orders') AS so(order_no text, invoice jsonb)
    CROSS JOIN LATERAL jsonb_to_record(coalesce(nullif(so.invoice, 'null'::jsonb), '{}'::jsonb)) AS inv(
        invoice_no text, issued_on date, status text, voided_on date
    )
    WHERE inv.invoice_no IS NOT NULL;

    INSERT INTO odm_demo.purchase_orders (order_no, supplier_code, created_on, expected_on, status)
    SELECT order_no, supplier_code, created_on, expected_on, status
    FROM jsonb_to_recordset(fixture->'purchase_orders') AS po(
        order_no text, supplier_code text, created_on date, expected_on date, status text
    );

    INSERT INTO odm_demo.purchase_order_items (order_no, sku, quantity)
    SELECT po.order_no, item.sku, item.quantity
    FROM jsonb_to_recordset(fixture->'purchase_orders') AS po(order_no text, items jsonb)
    CROSS JOIN LATERAL jsonb_to_recordset(po.items) AS item(sku text, quantity integer);

    INSERT INTO odm_demo.stock_documents (
        document_no, document_type, posted_on, approved_by, sales_order_no, purchase_order_no
    )
    SELECT document_no, document_type, posted_on, approved_by, sales_order_no, purchase_order_no
    FROM jsonb_to_recordset(fixture->'stock_documents') AS doc(
        document_no text, document_type text, posted_on date, approved_by text,
        sales_order_no text, purchase_order_no text
    );

    INSERT INTO odm_demo.stock_movements (document_no, sku, quantity_delta)
    SELECT doc.document_no, item.sku, item.quantity_delta
    FROM jsonb_to_recordset(fixture->'stock_documents') AS doc(document_no text, items jsonb)
    CROSS JOIN LATERAL jsonb_to_recordset(doc.items) AS item(sku text, quantity_delta integer);
END;
$load_seed$;

COMMIT;
