import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { audit } from "@/lib/audit";
import {
  attendanceExport,
  detailedOrderExport,
  financialExport,
  restaurantOrderExport,
} from "@/server/services/reports";

export async function GET(
  request: Request,
  context: { params: Promise<{ kind: string }> },
) {
  try {
    const admin = await requireAdmin();
    const { kind } = await context.params;
    const url = new URL(request.url);
    const format = url.searchParams.get("format") === "xlsx" ? "xlsx" : "csv";
    const ext = format === "xlsx" ? "xlsx" : "csv";
    const contentType =
      format === "xlsx"
        ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        : "text/csv; charset=utf-8";

    let data: string | Buffer;
    let filename: string;

    switch (kind) {
      case "restaurant":
        data = await restaurantOrderExport(true, format, "finalized");
        filename = `wss-restaurant-finalized.${ext}`;
        break;
      case "restaurant-incomplete":
        data = await restaurantOrderExport(false, format, "incomplete");
        filename = `wss-restaurant-incomplete.${ext}`;
        break;
      case "orders":
        data = await detailedOrderExport(format, url.searchParams.get("finalized") === "1");
        filename = `wss-orders-detailed.${ext}`;
        break;
      case "attendance":
        data = await attendanceExport(format);
        filename = `wss-attendance.${ext}`;
        break;
      case "financial":
        data = await financialExport(format);
        filename = `wss-financial-reconciliation.${ext}`;
        break;
      default:
        return NextResponse.json({ error: "گزارش نامعتبر است." }, { status: 400 });
    }

    await audit({
      actorId: admin.id,
      action: "report.export",
      entityType: "report",
      entityId: kind,
      payload: { format },
    });

    const body = typeof data === "string" ? data : new Uint8Array(data);
    return new NextResponse(body, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    if (error instanceof AppError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error(error);
    return NextResponse.json({ error: "خطا در تهیه خروجی." }, { status: 500 });
  }
}
