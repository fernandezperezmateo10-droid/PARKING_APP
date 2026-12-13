import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { trafficCameras } from "@/db/schema";
import { ensureSeeded } from "@/db/seed-data";
import { mapCameraToDTO } from "@/lib/mappers";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await ensureSeeded();
    const sp = req.nextUrl.searchParams;
    const lat = sp.get("lat") ? Number.parseFloat(sp.get("lat")!) : undefined;
    const lng = sp.get("lng") ? Number.parseFloat(sp.get("lng")!) : undefined;
    const limitParam = sp.get("limit")
      ? Number.parseInt(sp.get("limit")!, 10)
      : undefined;

    const rows = await db
      .select()
      .from(trafficCameras)
      .where(eq(trafficCameras.isActive, true));

    const hasRef =
      lat !== undefined &&
      lng !== undefined &&
      Number.isFinite(lat) &&
      Number.isFinite(lng);

    let list = rows.map((r) =>
      mapCameraToDTO(r, hasRef ? lat : undefined, hasRef ? lng : undefined)
    );

    if (hasRef) {
      list.sort((a, b) => (a.distanceMeters ?? 0) - (b.distanceMeters ?? 0));
    } else {
      list.sort((a, b) => a.name.localeCompare(b.name, "es"));
    }

    if (limitParam && Number.isFinite(limitParam) && limitParam > 0) {
      list = list.slice(0, Math.min(100, limitParam));
    }

    return NextResponse.json({ cameras: list });
  } catch (err) {
    console.error("[GET /api/cameras]", err);
    return NextResponse.json(
      { error: "No se pudieron cargar las cámaras de tráfico." },
      { status: 500 }
    );
  }
}
