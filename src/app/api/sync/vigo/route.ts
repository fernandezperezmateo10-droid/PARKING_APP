import { NextResponse } from "next/server";
import { ensureSeeded } from "@/db/seed-data";
import { syncVigoParkingsIfStale } from "@/lib/vigo-sync";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    await ensureSeeded();
    const sync = await syncVigoParkingsIfStale(true);
    return NextResponse.json({ ok: true, sync });
  } catch (err) {
    console.error("[POST /api/sync/vigo]", err);
    return NextResponse.json(
      { ok: false, error: "No se pudo sincronizar con datos.vigo.org." },
      { status: 500 }
    );
  }
}
