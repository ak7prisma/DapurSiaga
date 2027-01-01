import { NextResponse } from "next/server";
import { z } from "zod";
import { runOrderIntakeFlow } from "@/lib/agent-orchestrator";

const IntakeSchema = z.object({
  chat_text: z.string().min(3, "Teks pesanan terlalu pendek"),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = IntakeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Input tidak valid" },
        { status: 400 }
      );
    }

    const result = await runOrderIntakeFlow(parsed.data.chat_text);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal memproses pesanan" },
      { status: 500 }
    );
  }
}
