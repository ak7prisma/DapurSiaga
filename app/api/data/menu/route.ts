import { NextResponse } from "next/server";
import { z } from "zod";
import { getDbState, saveDbState } from "@/lib/db";

const MenuInputSchema = z.object({
  id: z.string().optional(),
  nama: z.string().min(1),
  harga_default: z.number().nonnegative(),
  waktu_masak_menit: z.number().positive(),
  porsi_per_batch: z.number().int().positive(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = MenuInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data menu tidak valid" },
        { status: 400 }
      );
    }

    const db = await getDbState();
    const newMenu = {
      id: parsed.data.id ?? `menu-${Date.now().toString().slice(-5)}`,
      nama: parsed.data.nama,
      harga_default: parsed.data.harga_default,
      waktu_masak_menit: parsed.data.waktu_masak_menit,
      porsi_per_batch: parsed.data.porsi_per_batch,
    };
    db.menu.push(newMenu);
    await saveDbState(db);
    return NextResponse.json({ ok: true, menu: newMenu });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menambah menu" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const parsed = MenuInputSchema.extend({ id: z.string().min(1) }).safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data menu tidak valid" },
        { status: 400 }
      );
    }

    const db = await getDbState();
    const menu = db.menu.find((m) => m.id === parsed.data.id);
    if (!menu) {
      return NextResponse.json({ error: "Menu tidak ditemukan" }, { status: 404 });
    }

    menu.nama = parsed.data.nama;
    menu.harga_default = parsed.data.harga_default;
    menu.waktu_masak_menit = parsed.data.waktu_masak_menit;
    menu.porsi_per_batch = parsed.data.porsi_per_batch;

    await saveDbState(db);
    return NextResponse.json({ ok: true, menu });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal mengubah menu" },
      { status: 500 }
    );
  }
}
