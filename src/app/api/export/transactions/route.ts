import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { buildMyFlowExcelReport } from "@/lib/export/excel-report";
import { toISODate } from "@/lib/utils";
import type { Account, Transaction } from "@/types/database";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const from = searchParams.get("from");
  const to = searchParams.get("to");
  const accountId = searchParams.get("account");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let query = supabase
    .from("transactions")
    .select(
      "*, account:accounts!transactions_account_id_fkey(name), destination_account:accounts!transactions_destination_account_id_fkey(name), category:categories(name)"
    )
    .is("deleted_at", null)
    .order("transaction_date", { ascending: false });

  if (from) query = query.gte("transaction_date", from);
  if (to) query = query.lte("transaction_date", to);
  if (accountId) {
    query = query.or(`account_id.eq.${accountId},destination_account_id.eq.${accountId}`);
  }

  const [{ data: rows, error }, { data: accounts }, { data: profile }] = await Promise.all([
    query,
    supabase.from("accounts").select("*").order("created_at", { ascending: true }),
    supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
  ]);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const buffer = await buildMyFlowExcelReport({
    transactions: (rows as Transaction[]) ?? [],
    accounts: (accounts as Account[]) ?? [],
    from,
    to,
    userName: profile?.full_name ?? user.email ?? null,
  });

  const filename = `myflow-laporan-${toISODate(new Date())}.xlsx`;

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
