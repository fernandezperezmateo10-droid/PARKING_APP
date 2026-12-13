import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { parkingZones, userFavorites } from "@/db/schema";

export const dynamic = "force-dynamic";

const clientIdSchema = z
  .string()
  .trim()
  .regex(/^[a-zA-Z0-9_-]{8,64}$/, "clientId no válido");

const favBodySchema = z.object({
  clientId: clientIdSchema,
  zoneId: z.number().int().positive(),
});

export async function GET(req: NextRequest) {
  try {
    const raw = req.nextUrl.searchParams.get("clientId") ?? "";
    const parsed = clientIdSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ zoneIds: [] });
    }
    const rows = await db
      .select({ zoneId: userFavorites.zoneId })
      .from(userFavorites)
      .where(eq(userFavorites.clientId, parsed.data));

    return NextResponse.json({ zoneIds: rows.map((r) => r.zoneId) });
  } catch (err) {
    console.error("[GET /api/favorites]", err);
    return NextResponse.json(
      { error: "Error al cargar favoritos." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const json = (await req.json().catch(() => null)) as unknown;
    const parsed = favBodySchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Datos de favorito no válidos." },
        { status: 400 }
      );
    }

    const exists = await db
      .select({ id: parkingZones.id })
      .from(parkingZones)
      .where(eq(parkingZones.id, parsed.data.zoneId))
      .limit(1);
    if (exists.length === 0) {
      return NextResponse.json(
        { error: "Zona no encontrada." },
        { status: 404 }
      );
    }

    await db
      .insert(userFavorites)
      .values({
        clientId: parsed.data.clientId,
        zoneId: parsed.data.zoneId,
      })
      .onConflictDoNothing();

    return NextResponse.json({ ok: true, isFavorite: true }, { status: 201 });
  } catch (err) {
    console.error("[POST /api/favorites]", err);
    return NextResponse.json(
      { error: "No se pudo guardar el favorito." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const json = (await req.json().catch(() => null)) as unknown;
    const parsed = favBodySchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Datos de favorito no válidos." },
        { status: 400 }
      );
    }

    await db
      .delete(userFavorites)
      .where(
        and(
          eq(userFavorites.clientId, parsed.data.clientId),
          eq(userFavorites.zoneId, parsed.data.zoneId)
        )
      );

    return NextResponse.json({ ok: true, isFavorite: false });
  } catch (err) {
    console.error("[DELETE /api/favorites]", err);
    return NextResponse.json(
      { error: "No se pudo quitar el favorito." },
      { status: 500 }
    );
  }
}
