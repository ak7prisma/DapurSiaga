import { NextResponse } from "next/server";
import { getDbState } from "@/lib/db";
import { generateInvoiceDpPdf } from "@/lib/documents";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const pesananId = searchParams.get("pesanan_id");
    if (!pesananId) {
      return NextResponse.json({ error: "pesanan_id wajib diisi" }, { status: 400 });
    }

    const db = await getDbState();
    const pesanan = db.pesanan.find((p) => p.id === pesananId);
    if (!pesanan) {
      return NextResponse.json({ error: "Pesanan tidak ditemukan" }, { status: 404 });
    }

    const doc = generateInvoiceDpPdf({
      pesanan,
      menuList: db.menu,
    });

    return NextResponse.json(doc);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal membuat dokumen" },
      { status: 500 }
    );
  }
}
