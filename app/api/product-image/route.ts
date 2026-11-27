import type { NextRequest } from "next/server";
import { sessionCookieName, sessionIdPattern, workspaceDatabase } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const session = request.cookies.get(sessionCookieName)?.value;
  const sku = request.nextUrl.searchParams.get("sku");
  const version = request.nextUrl.searchParams.get("v");
  if (!session || !sessionIdPattern.test(session) || !sku || !/^[A-Z0-9_-]{1,36}$/.test(sku)
    || !version || !sessionIdPattern.test(version)) {
    return new Response(null, { status: 404 });
  }
  const { db, schema } = await workspaceDatabase(session);
  const [image] = await db.query<{ data: string }>(
    `SELECT encode(image_bytes, 'base64') AS data FROM ${schema}.product_images WHERE sku=$1 AND version=$2::uuid`,
    [sku, version],
  );
  if (!image) return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  return new Response(new Uint8Array(Buffer.from(image.data, "base64")), {
    headers: { "Content-Type": "image/webp", "Cache-Control": "private, max-age=3600", "Vary": "Cookie" },
  });
}
