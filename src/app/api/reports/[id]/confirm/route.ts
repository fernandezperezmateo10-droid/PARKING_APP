import { NextRequest, NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { parkingZones, spotReports } from "@/db/schema";
import { mapReportToDTO } from "@/lib/mappers";

export const dynamic = "force-dynamic";

export async function PATCH(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!/^\d+$/.test(id)) {
      return NextResponse.json({ error: "ID no válido." }, { status: 400 });
    }
    const reportId = Number.parseInt(id, 10);

    const existing = await db
      .select()
      .from(spotReports)
      .where(eq(spotReports.id, reportId))
      .limit(1);

    if (existing.length === 0) {
      return NextResponse.json(
        { error: "Aviso no encontrado." },
        { status: 404 }
      );
    }

    const now = Date.now();
    const maxExpires = now + 30 * 60_000;
    const extended = Math.min(
      maxExpires,
      Math.max(existing[0].expiresAt.getTime(), now) + 5 * 60_000
    );

    const [updated] = await db
      .update(spotReports)
      .set({
        confirmations: sql`${spotReports.confirmations} + 1`,
        expiresAt: new Date(extended),
      })
      .where(eq(spotReports.id, reportId))
      .returning();

    let zoneName: string | null = null;
    if (updated.zoneId) {
      const z = await db
        .select({ name: parkingZones.name })
        .from(parkingZones)
        .where(eq(parkingZones.id, updated.zoneId))
        .limit(1);
      zoneName = z[0]?.name ?? null;
    }

    return NextResponse.json({ report: mapReportToDTO(updated, zoneName) });
  } catch (err) {
    console.error("[PATCH /api/reports/[id]/confirm]", err);
    return NextResponse.json(
      { error: "No se pudo confirmar el aviso." },
      { status: 500 }
    );
  }
}
