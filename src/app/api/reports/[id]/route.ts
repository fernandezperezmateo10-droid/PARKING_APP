import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { spotReports } from "@/db/schema";

export const dynamic = "force-dynamic";

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!/^\d+$/.test(id)) {
      return NextResponse.json({ error: "ID no válido." }, { status: 400 });
    }
    const reportId = Number.parseInt(id, 10);
    const deleted = await db
      .delete(spotReports)
      .where(eq(spotReports.id, reportId))
      .returning({ id: spotReports.id });

    if (deleted.length === 0) {
      return NextResponse.json(
        { error: "Aviso no encontrado." },
        { status: 404 }
      );
    }
    return NextResponse.json({ ok: true, id: reportId });
  } catch (err) {
    console.error("[DELETE /api/reports/[id]]", err);
    return NextResponse.json(
      { error: "No se pudo eliminar el aviso." },
      { status: 500 }
    );
  }
}
