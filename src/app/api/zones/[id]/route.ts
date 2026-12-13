import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import {
  parkingZones,
  spotReports,
  trafficCameras,
  userFavorites,
} from "@/db/schema";
import { ensureSeeded } from "@/db/seed-data";
import { mapCameraToDTO, mapReportToDTO, mapZoneToDTO } from "@/lib/mappers";
import type { ZoneDetailResponseDTO } from "@/lib/types";
import { getMadridTimeParts, getXerStatus, isInsideVigo } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureSeeded();
    const { id } = await context.params;
    const isNumeric = /^\d+$/.test(id);

    const rows = await db
      .select()
      .from(parkingZones)
      .where(
        isNumeric
          ? eq(parkingZones.id, Number.parseInt(id, 10))
          : eq(parkingZones.slug, id)
      )
      .limit(1);

    if (rows.length === 0) {
      return NextResponse.json(
        { error: "Zona de aparcamiento no encontrada." },
        { status: 404 }
      );
    }

    const row = rows[0];
    const sp = req.nextUrl.searchParams;
    const clientId = sp.get("clientId")?.trim() ?? "";
    const latParam = sp.get("lat");
    const lngParam = sp.get("lng");
    const parsedLat = latParam ? Number.parseFloat(latParam) : NaN;
    const parsedLng = lngParam ? Number.parseFloat(lngParam) : NaN;
    const hasRef =
      Number.isFinite(parsedLat) &&
      Number.isFinite(parsedLng) &&
      isInsideVigo(parsedLat, parsedLng);

    const now = new Date();
    const since = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    const [reports, cameras, favs] = await Promise.all([
      db
        .select()
        .from(spotReports)
        .where(
          and(eq(spotReports.zoneId, row.id), gt(spotReports.createdAt, since))
        )
        .orderBy(desc(spotReports.createdAt))
        .limit(12),
      db
        .select()
        .from(trafficCameras)
        .where(eq(trafficCameras.isActive, true)),
      clientId && /^[a-zA-Z0-9_-]{8,64}$/.test(clientId)
        ? db
            .select({ id: userFavorites.id })
            .from(userFavorites)
            .where(
              and(
                eq(userFavorites.clientId, clientId),
                eq(userFavorites.zoneId, row.id)
              )
            )
            .limit(1)
        : Promise.resolve([]),
    ]);

    const activeReportsCount = reports.filter(
      (r) => r.expiresAt.getTime() > now.getTime()
    ).length;

    const nearbyCameras = cameras
      .map((c) => mapCameraToDTO(c, row.lat, row.lng))
      .filter((c) => (c.distanceMeters ?? Infinity) <= 1500)
      .sort((a, b) => (a.distanceMeters ?? 0) - (b.distanceMeters ?? 0))
      .slice(0, 2);

    const xerStatus = getXerStatus(now);
    const { hour } = getMadridTimeParts(now);

    const body: ZoneDetailResponseDTO = {
      zone: mapZoneToDTO(row, {
        refLat: hasRef ? parsedLat : null,
        refLng: hasRef ? parsedLng : null,
        isFavorite: favs.length > 0,
        recentReportsCount: activeReportsCount,
      }),
      reports: reports.map((r) => mapReportToDTO(r, row.name)),
      nearbyCameras,
      xerStatus,
      currentMadridHour: hour,
    };

    return NextResponse.json(body);
  } catch (err) {
    console.error("[GET /api/zones/[id]]", err);
    return NextResponse.json(
      { error: "Error al cargar el detalle de la zona." },
      { status: 500 }
    );
  }
}
