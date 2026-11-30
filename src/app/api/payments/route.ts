import { NextResponse } from "next/server";
import { assertSameOrigin, requireUser } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { parseTomanInput } from "@/lib/format";
import { submitPayment } from "@/server/services/payments";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await requireUser();
    const formData = await request.formData();
    const amount = parseTomanInput(String(formData.get("amount") ?? ""));
    const file = formData.get("receipt");
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json(
        { error: "تصویر یا فایل PDF رسید پرداخت را انتخاب کنید." },
        { status: 400 },
      );
    }
    const payment = await submitPayment(user, amount, file);
    return NextResponse.json({ ok: true, id: payment.id }, { status: 201 });
  } catch (error) {
    if (error instanceof AppError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
    }
    console.error(error);
    return NextResponse.json({ error: "خطا در ثبت رسید پرداخت." }, { status: 500 });
  }
}
