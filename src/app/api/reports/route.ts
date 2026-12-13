import { NextRequest, NextResponse } from "next/server";
import { desc, eq, gt } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { parkingZones, spotReports } from "@/db/schema";
import { ensureSeeded } from "@/db/seed-data";
import { mapReportToDTO, mapZoneToDTO } from "@/lib/mappers";
import { VIGO_BOUNDS, haversineMeters } from "@/lib/utils";

export const dynamic = "force-dynamic";

const createReportSchema = z.object({
  zoneId: z.number().int().positive().nullable().optional(),
  reportType: z.enum([
    "leaving_free",
    "spotted_free",
    "just_parked",
    "zone_full",
  ]),
  spotsDelta: z.number().int().min(1).max(5).default(1),
  lat: z
    .number()
    .min(VIGO_BOUNDS.minLat, "La ubicación debe estar dentro de Vigo.")
    .max(VIGO_BOUNDS.maxLat, "La ubicación debe estar dentro de Vigo."),
  lng: z
    .number()
    .min(VIGO_BOUNDS.minLng, "La ubicación debe estar dentro de Vigo.")
    .max(VIGO_BOUNDS.maxLng, "La ubicación debe estar dentro de Vigo."),
  streetLabel: z.string().trim().max(160).optional().nullable(),
  note: z.string().trim().max(240).optional().nullable(),
  reporterAlias: z.string().trim().min(1).max(60).optional(),
  autoMatchZone: z.boolean().optional().default(true),
});

export async function GET(req: NextRequest) {
  try {
    await ensureSeeded();
    const sp = req.nextUrl.searchParams;
    const zoneIdParam = sp.get("zoneId");
    const includeRecent = sp.get("includeRecent") === "true";

    const now = new Date();
    const cutoff = includeRecent
      ? new Date(now.getTime() - 2 * 60 * 60 * 1000)
      : now;

    const rows = await db
      .select({
        report: spotReports,
        zoneName: parkingZones.name,
      })
      .from(spotReports)
      .leftJoin(parkingZones, eq(spotReports.zoneId, parkingZones.id))
      .where(
        includeRecent
          ? gt(spotReports.createdAt, cutoff)
          : gt(spotReports.expiresAt, now)
      )
      .orderBy(desc(spotReports.createdAt))
      .limit(60);

    const filtered = zoneIdParam && /^\d+$/.test(zoneIdParam)
      ? rows.filter(
          (r) => r.report.zoneId === Number.parseInt(zoneIdParam, 10)
        )
      : rows;

    return NextResponse.json({
      reports: filtered.map((r) => mapReportToDTO(r.report, r.zoneName)),
    });
  } catch (err) {
    console.error("[GET /api/reports]", err);
    return NextResponse.json(
      { error: "No se pudieron obtener los avisos." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    await ensureSeeded();
    const json = (await req.json().catch(() => null)) as unknown;
    const parsed = createReportSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ?? "Datos del aviso no válidos.",
          issues: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const now = new Date();
    const ttlMinutes = data.reportType === "zone_full" ? 25 : 20;
    const expiresAt = new Date(now.getTime() + ttlMinutes * 60_000);

    const result = await db.transaction(async (tx) => {
      let matchedZoneId: number | null = data.zoneId ?? null;
      let matchedZone = null;

      if (matchedZoneId != null) {
        const found = await tx
          .select()
          .from(parkingZones)
          .where(eq(parkingZones.id, matchedZoneId))
          .limit(1);
        if (found.length === 0) {
          throw new Error("ZONE_NOT_FOUND");
        }
        matchedZone = found[0];
      } else if (data.autoMatchZone) {
        const all = await tx.select().from(parkingZones);
        let bestDist = 250; // meters
        for (const z of all) {
          const d = haversineMeters(data.lat, data.lng, z.lat, z.lng);
          if (d < bestDist) {
            bestDist = d;
            matchedZone = z;
            matchedZoneId = z.id;
          }
        }
      }

      const [created] = await tx
        .insert(spotReports)
        .values({
          zoneId: matchedZoneId,
          reportType: data.reportType,
          spotsDelta: data.spotsDelta,
          lat: data.lat,
          lng: data.lng,
          streetLabel:
            data.streetLabel?.trim() || matchedZone?.address || "Vigo",
          note: data.note?.trim() || null,
          reporterAlias: data.reporterAlias?.trim() || "Conductor/a",
          confirmations: 0,
          createdAt: now,
          expiresAt,
        })
        .returning();

      let updatedZone = matchedZone;
      if (matchedZone) {
        // Adjust availability immediately in DB (for live-sensor garages, keep subtle +/- feedback until next official poll; for estimated/street zones, apply full delta)
        const isPositive =
          data.reportType === "leaving_free" ||
          data.reportType === "spotted_free";
        let nextAvailable = matchedZone.availableSpots;
        if (data.reportType === "zone_full") {
          nextAvailable =
            matchedZone.dataSource === "vigo_live"
              ? Math.max(0, matchedZone.availableSpots - data.spotsDelta)
              : Math.min(
                  matchedZone.availableSpots,
                  Math.max(0, Math.round(matchedZone.totalSpots * 0.03))
                );
        } else {
          const delta = isPositive ? data.spotsDelta : -data.spotsDelta;
          nextAvailable = Math.max(
            0,
            Math.min(matchedZone.totalSpots, matchedZone.availableSpots + delta)
          );
        }
        const nextOcc = Math.max(
          0,
          Math.min(
            100,
            Math.round(
              ((matchedZone.totalSpots - nextAvailable) /
                matchedZone.totalSpots) *
                100
            )
          )
        );

        const [saved] = await tx
          .update(parkingZones)
          .set({
            availableSpots: nextAvailable,
            occupancyPct: nextOcc,
            lastUpdatedAt: now,
          })
          .where(eq(parkingZones.id, matchedZone.id))
          .returning();
        if (saved) updatedZone = saved;
      }

      return { created, updatedZone };
    });

    return NextResponse.json(
      {
        report: mapReportToDTO(
          result.created,
          result.updatedZone?.name ?? null
        ),
        zone: result.updatedZone ? mapZoneToDTO(result.updatedZone) : null,
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof Error && err.message === "ZONE_NOT_FOUND") {
      return NextResponse.json(
        { error: "La zona seleccionada no existe." },
        { status: 404 }
      );
    }
    console.error("[POST /api/reports]", err);
    return NextResponse.json(
      { error: "No se pudo publicar el aviso." },
      { status: 500 }
    );
  }
}
