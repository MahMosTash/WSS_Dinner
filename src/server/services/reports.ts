import ExcelJS from "exceljs";
import { prisma } from "@/lib/prisma";
import { computeOrderTotalWithTax, sanitizeSpreadsheetCell } from "@/lib/domain/finance";
import { allActiveOrderBundles } from "@/server/order-context";
import { assertConfigReadyForOrdering } from "@/server/gate";
import { ORDER_STATUS_LABEL } from "@/lib/domain/order-status";

type TabularCell = string | number;

function toCsv(headers: string[], rows: TabularCell[][]) {
  const all = [headers, ...rows];
  const body = all
    .map((row) =>
      row
        .map((cell) => {
          const safe =
            typeof cell === "number" ? String(cell) : sanitizeSpreadsheetCell(String(cell));
          return `"${safe.replaceAll('"', '""')}"`;
        })
        .join(","),
    )
    .join("\n");
  return `\uFEFF${body}\n`;
}

async function toXlsx(sheetName: string, headers: string[], rows: TabularCell[][]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "WSS Dinner";
  wb.created = new Date();
  const ws = wb.addWorksheet(sheetName, {
    views: [{ rightToLeft: true, state: "frozen", ySplit: 1 }],
  });

  ws.addRow(headers.map((h) => sanitizeSpreadsheetCell(h)));
  const headerRow = ws.getRow(1);
  headerRow.font = { bold: true };
  headerRow.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFF0ECF5" },
  };

  for (const row of rows) {
    ws.addRow(
      row.map((cell) =>
        typeof cell === "number" ? cell : sanitizeSpreadsheetCell(String(cell)),
      ),
    );
  }

  ws.columns.forEach((col, i) => {
    const headerLen = headers[i]?.length ?? 10;
    const maxDataLen = rows.reduce((max, r) => Math.max(max, String(r[i] ?? "").length), 0);
    col.width = Math.min(48, Math.max(12, Math.max(headerLen, maxDataLen) + 4));
  });

  const buffer = await wb.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

export async function buildRestaurantOrderTable(mode: "finalized" | "incomplete" | "all") {
  const bundles = await allActiveOrderBundles();
  const selected = bundles.filter((b) => {
    if (mode === "finalized") return Boolean(b.order.finalizedAt);
    if (mode === "incomplete") return !b.order.finalizedAt && b.order.items.some((i) => i.quantity > 0);
    return b.order.items.some((i) => i.quantity > 0);
  });

  const map = new Map<string, { name: string; category: string; qty: number; unit: number }>();
  for (const b of selected) {
    for (const item of b.order.items) {
      if (item.quantity <= 0) continue;
      // Group by menuItemId + unitPriceToman so historical price differences stay accurate
      const key = `${item.menuItemId}:${item.unitPriceToman}`;
      const current = map.get(key) ?? {
        name: item.nameSnapshot,
        category: item.menuItem.category.name,
        qty: 0,
        unit: item.unitPriceToman,
      };
      current.qty += item.quantity;
      map.set(key, current);
    }
  }

  const headers = ["نام غذا", "دسته‌بندی", "تعداد کل", "قیمت واحد (تومان)", "جمع اقلام (تومان)"];
  const rows: TabularCell[][] = Array.from(map.values())
    .sort((a, b) => a.category.localeCompare(b.category, "fa") || a.name.localeCompare(b.name, "fa"))
    .map((r) => [r.name, r.category, r.qty, r.unit, r.qty * r.unit]);

  const subtotal = rows.reduce((s, r) => s + Number(r[4] ?? 0), 0);
  const { tax, total: grandTotal } = computeOrderTotalWithTax(subtotal);

  return { headers, rows, subtotal, tax, grandTotal };
}

export async function restaurantOrderExport(
  onlyFinalized: boolean,
  format: "csv" | "xlsx" = "csv",
  modeOverride?: "finalized" | "incomplete" | "all",
) {
  const mode = modeOverride ?? (onlyFinalized ? "finalized" : "all");
  const { headers, rows, subtotal, tax, grandTotal } = await buildRestaurantOrderTable(mode);
  const exportRows: TabularCell[][] =
    rows.length > 0
      ? [
          ...rows,
          ["جمع اقلام", "", "", "", subtotal],
          ["مالیات بر ارزش افزوده (۱۰٪)", "", "", "", tax],
          ["جمع نهایی فاکتور", "", "", "", grandTotal],
        ]
      : rows;
  if (format === "xlsx") return toXlsx("سفارش رستوران", headers, exportRows);
  return toCsv(headers, exportRows);
}

export async function buildDetailedOrderTable(onlyFinalized = false) {
  const bundles = await allActiveOrderBundles();
  const filtered = onlyFinalized ? bundles.filter((b) => Boolean(b.order.finalizedAt)) : bundles;
  const headers = [
    "نوع",
    "نام گروه یا فرد",
    "اعضا",
    "تعداد اعضا",
    "تعداد مهمان همراه",
    "مجموع حاضرین",
    "اقلام انتخاب‌شده",
    "جمع اقلام (تومان)",
    "مالیات ۱۰٪ (تومان)",
    "جمع نهایی سفارش (تومان)",
    "بودجه تخصیصی (تومان)",
    "پرداخت تأییدشده (تومان)",
    "مانده پرداخت (تومان)",
    "وضعیت سفارش",
  ];
  const rows: TabularCell[][] = filtered.map((b) => {
    const kind = b.order.groupId ? "گروهی" : "فردی";
    const name = b.order.group?.name ?? b.order.user?.displayName ?? "—";
    const members = b.members.map((m) => m.displayName).join("، ");
    const foods = b.order.items
      .filter((i) => i.quantity > 0)
      .map((i) => `${i.nameSnapshot} × ${i.quantity}`)
      .join("؛ ");
    return [
      kind,
      name,
      members,
      b.counts.originalParticipants,
      b.counts.plusOnes,
      b.counts.totalAttendees,
      foods || "—",
      b.money.orderSubtotal,
      b.money.orderTax,
      b.money.orderTotal,
      b.money.allocatedBudget,
      b.money.approvedCredit,
      b.money.outstandingPayment,
      ORDER_STATUS_LABEL[b.status],
    ];
  });
  return { headers, rows };
}

export async function detailedOrderExport(format: "csv" | "xlsx" = "csv", onlyFinalized = false) {
  const { headers, rows } = await buildDetailedOrderTable(onlyFinalized);
  if (format === "xlsx") return toXlsx("جزئیات سفارش‌ها", headers, rows);
  return toCsv(headers, rows);
}

export async function buildAttendanceTable() {
  const users = await prisma.user.findMany({
    where: { role: "PARTICIPANT" },
    include: { participation: true, membership: { include: { group: true } } },
    orderBy: { displayName: "asc" },
  });
  const headers = [
    "نام",
    "نام کاربری",
    "وضعیت حساب",
    "وضعیت حضور",
    "مهمان همراه (پلاس‌وان)",
    "گروه",
    "مجموع افراد مرتبط",
  ];
  const rows: TabularCell[][] = users.map((u) => {
    const att = u.participation?.attendance ?? "PENDING";
    const plus = u.participation?.plusOne ? "بله" : "خیر";
    const related = att === "ATTENDING" ? 1 + (u.participation?.plusOne ? 1 : 0) : 0;
    return [
      u.displayName,
      u.username,
      u.accountStatus === "ACTIVE" ? "فعال" : "غیرفعال",
      att === "ATTENDING" ? "شرکت می‌کند" : att === "NOT_ATTENDING" ? "شرکت نمی‌کند" : "نامشخص",
      plus,
      u.membership?.group.name ?? "فردی",
      related,
    ];
  });
  return { headers, rows };
}

export async function attendanceExport(format: "csv" | "xlsx" = "csv") {
  const { headers, rows } = await buildAttendanceTable();
  if (format === "xlsx") return toXlsx("حضور و مهمانان", headers, rows);
  return toCsv(headers, rows);
}

export async function buildFinancialTable() {
  const bundles = await allActiveOrderBundles();
  const headers = [
    "شناسه سفارش",
    "نام گروه یا فرد",
    "اعضا",
    "بودجه تخصیصی (تومان)",
    "جمع اقلام (تومان)",
    "مالیات ۱۰٪ (تومان)",
    "جمع نهایی سفارش (تومان)",
    "مبلغ اضافه مورد نیاز (تومان)",
    "پرداخت تأییدشده خالص (تومان)",
    "پرداخت در انتظار بررسی (تومان)",
    "پرداخت ردشده (تومان)",
    "مانده پرداخت (تومان)",
    "تعهد بازپرداخت (تومان)",
    "بازپرداخت ثبت‌شده (تومان)",
  ];
  const rows: TabularCell[][] = bundles.map((b) => {
    const pending = b.order.payments
      .filter((p) => p.status === "PENDING")
      .reduce((s, p) => s + p.declaredAmount, 0);
    const rejected = b.order.payments
      .filter((p) => p.status === "REJECTED")
      .reduce((s, p) => s + p.declaredAmount, 0);
    const recorded = b.order.refunds
      .filter((r) => r.kind === "RECORDED")
      .reduce((s, r) => s + r.amountToman, 0);
    const name = b.order.group?.name ?? b.order.user?.displayName ?? "—";
    const members = b.members.map((m) => m.username).join("، ");
    return [
      b.order.id,
      name,
      members,
      b.money.allocatedBudget,
      b.money.orderSubtotal,
      b.money.orderTax,
      b.money.orderTotal,
      b.money.additionalRequired,
      b.money.approvedCredit,
      pending,
      rejected,
      b.money.outstandingPayment,
      b.refundObligation,
      recorded,
    ];
  });
  return { headers, rows };
}

export async function financialExport(format: "csv" | "xlsx" = "csv") {
  const { headers, rows } = await buildFinancialTable();
  if (format === "xlsx") return toXlsx("تطبیق مالی", headers, rows);
  return toCsv(headers, rows);
}

export async function adminOverview() {
  const [users, groups, payments, { settings, missing }, bundles] = await Promise.all([
    prisma.user.findMany({
      where: { role: "PARTICIPANT" },
      include: { participation: true, membership: true, individualOrder: true },
    }),
    prisma.dinnerGroup.findMany({
      where: { archivedAt: null },
      include: { memberships: true, order: true },
    }),
    prisma.payment.findMany(),
    assertConfigReadyForOrdering(),
    allActiveOrderBundles(),
  ]);

  const attending = users.filter((u) => u.participation?.attendance === "ATTENDING");
  const notAttending = users.filter((u) => u.participation?.attendance === "NOT_ATTENDING");
  const pendingAtt = users.filter((u) => !u.participation || u.participation.attendance === "PENDING");
  const plusOnes = attending.filter((u) => u.participation?.plusOne).length;
  const allocated = bundles.reduce((s, b) => s + b.money.allocatedBudget, 0);
  const orderValue = bundles.reduce((s, b) => s + b.money.orderTotal, 0);
  const approved = payments
    .filter((p) => p.status === "APPROVED")
    .reduce((s, p) => s + (p.verifiedAmount ?? 0), 0);
  const outstanding = bundles.reduce((s, b) => s + b.money.outstandingPayment, 0);
  const refunds = bundles.reduce((s, b) => s + b.refundObligation, 0);
  const finalized = bundles.filter((b) => b.status === "FINALIZED").length;
  const incomplete = bundles.filter(
    (b) => b.status !== "FINALIZED" && b.status !== "NOT_STARTED",
  ).length;
  const individualOrders = bundles.filter((b) => Boolean(b.order.userId)).length;
  const postDeadlinePending = payments.filter(
    (p) => p.postDeadlineFlag && !p.postDeadlineResolvedAt,
  ).length;

  return {
    settings,
    missingConfig: missing,
    totalParticipants: users.length,
    attending: attending.length,
    notAttending: notAttending.length,
    pendingAttendance: pendingAtt.length,
    plusOnes,
    totalExpected: attending.length + plusOnes,
    groups: groups.length,
    individualOrders,
    finalized,
    incomplete,
    paymentsPending: payments.filter((p) => p.status === "PENDING").length,
    postDeadlinePending,
    allocated,
    orderValue,
    approved,
    outstanding,
    refunds,
    bundles,
  };
}
