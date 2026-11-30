import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { readReceipt } from "@/lib/receipts";
import { canAccessOrder, loadOrderBundle } from "@/server/order-context";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const payment = await prisma.payment.findUnique({ where: { id } });
    if (!payment) {
      return NextResponse.json({ error: "رسید پیدا نشد." }, { status: 404 });
    }
    const bundle = await loadOrderBundle(payment.orderId);
    const allowed =
      user.role === "ADMIN" ||
      payment.submitterId === user.id ||
      (bundle ? canAccessOrder(user.id, user.role, bundle) : false);
    if (!allowed) {
      return NextResponse.json({ error: "اجازه دسترسی به این رسید را ندارید." }, { status: 403 });
    }
    const buf = await readReceipt(payment.receiptPath);
    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        "Content-Type": payment.receiptMime,
        "Content-Disposition": `inline; filename="receipt-${payment.id}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    if (error instanceof AppError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error(error);
    return NextResponse.json({ error: "خطا در بارگذاری رسید." }, { status: 500 });
  }
}
