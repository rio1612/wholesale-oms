import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { BusinessError } from "./actions";
import type { Query } from "./db";
import { maxProductImageBytes } from "./model";

function supportedImage(bytes: Buffer) {
  const png = bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const jpeg = bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]));
  const webp = bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
  return png || jpeg || webp;
}

export async function saveProductImage(q: Query, schema: string, sku: string, encoded: string) {
  const source = Buffer.from(encoded, "base64");
  if (source.byteLength > maxProductImageBytes) throw new BusinessError("Ảnh sản phẩm tối đa 2 MB.", 422);
  if (source.toString("base64") !== encoded || !supportedImage(source)) {
    throw new BusinessError("Chọn tệp ảnh JPG, PNG hoặc WebP hợp lệ.", 422);
  }
  let image: Buffer;
  try {
    image = await sharp(source, { limitInputPixels: 32_000_000 })
      .autoOrient()
      .resize(640, 640, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 86 })
      .toBuffer();
  } catch {
    throw new BusinessError("Không đọc được ảnh. Kiểm tra định dạng và kích thước tệp.", 422);
  }
  await q(`INSERT INTO ${schema}.product_images (sku, version, image_bytes)
      VALUES ($1, $2::uuid, decode($3, 'base64'))
      ON CONFLICT (sku) DO UPDATE SET version=excluded.version, image_bytes=excluded.image_bytes`,
    [sku, randomUUID(), image.toString("base64")]);
}
