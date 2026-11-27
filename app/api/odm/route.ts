import { randomUUID } from "node:crypto";
import { type NextRequest, NextResponse } from "next/server";
import { BusinessError, requestSchema } from "@/lib/actions";
import { sessionCookieName, sessionIdPattern, workspaceDatabase } from "@/lib/db";
import { runAction } from "@/lib/mutations";
import { readWorkspace } from "@/lib/records";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "private, no-store" };

function getSession(request: NextRequest) {
  const existing = request.cookies.get(sessionCookieName)?.value;
  return existing && sessionIdPattern.test(existing) ? existing : null;
}

function errorResponse(error: unknown) {
  if (error instanceof BusinessError) return NextResponse.json({ error: error.message }, { status: error.status, headers });
  if (error && typeof error === "object" && "code" in error && error.code === "23505") {
    return NextResponse.json({ error: "Mã đơn, SKU hoặc chứng từ này đã tồn tại." }, { status: 409, headers });
  }
  console.error("ODM request failed", error);
  return NextResponse.json({ error: "Chưa thể kết nối dữ liệu. Vui lòng thử lại." }, { status: 500, headers });
}

export async function GET(request: NextRequest) {
  const existing = getSession(request);
  const session = existing ?? randomUUID();
  try {
    const { db, schema } = await workspaceDatabase(session);
    const response = NextResponse.json({ workspace: await readWorkspace(db.query, schema) }, { headers });
    if (!existing) response.cookies.set(sessionCookieName, session, {
      httpOnly: true, sameSite: "strict", path: "/",
      secure: request.nextUrl.protocol === "https:" || request.headers.get("x-forwarded-proto") === "https",
      maxAge: 60 * 60 * 24 * 7,
    });
    return response;
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  const session = getSession(request);
  if (!session || request.headers.get("sec-fetch-site") === "cross-site") {
    return NextResponse.json({ error: "Phiên UAT cần được mở lại." }, { status: 403, headers });
  }
  try {
    const body = await request.json().catch(() => null);
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Kiểm tra các trường bắt buộc, ngày và số lượng." }, { status: 422, headers });
    }
    const { db, schema } = await workspaceDatabase(session, true);
    const { request_id, action } = parsed.data;
    const result = await db.transaction(q => runAction(q, schema, request_id, action));
    return NextResponse.json({ result, workspace: await readWorkspace(db.query, schema) }, { headers });
  } catch (error) {
    return errorResponse(error);
  }
}
