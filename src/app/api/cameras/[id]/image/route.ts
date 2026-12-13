import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { trafficCameras } from "@/db/schema";
import { ensureSeeded } from "@/db/seed-data";

export const dynamic = "force-dynamic";

function detectImageMime(buf: Uint8Array): string | null {
  if (buf.length < 4) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "image/jpeg";
  }
  // PNG: 89 50 4E 47
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    return "image/png";
  }
  // GIF: 47 49 46
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46) {
    return "image/gif";
  }
  return null;
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureSeeded();
    const { id } = await context.params;
    // Strict allowlist format to prevent SSRF/injection
    if (!/^[0-9]{1,4}$/.test(id)) {
      return NextResponse.json(
        { error: "Identificador de cámara no válido." },
        { status: 400 }
      );
    }

    const found = await db
      .select({ id: trafficCameras.id })
      .from(trafficCameras)
      .where(eq(trafficCameras.id, id))
      .limit(1);

    if (found.length === 0) {
      return NextResponse.json(
        { error: "Cámara no encontrada." },
        { status: 404 }
      );
    }

    const upstreamUrl = `https://camaras.vigo.org/webcam/camv2.php?id=${encodeURIComponent(id)}`;
    const res = await fetch(upstreamUrl, {
      method: "GET",
      headers: {
        Accept: "image/jpeg,image/png,image/*;q=0.8",
        "User-Agent": "VigoPark/1.0",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
    });

    if (!res.ok) {
      return NextResponse.json(
        { error: "Cámara temporalmente no disponible." },
        { status: 502 }
      );
    }

    const arrayBuf = await res.arrayBuffer();
    const bytes = new Uint8Array(arrayBuf);
    const mime = detectImageMime(bytes);
    if (!mime) {
      return NextResponse.json(
        { error: "La cámara no devolvió una imagen válida." },
        { status: 502 }
      );
    }

    const lastModified = res.headers.get("last-modified");
    const headers: Record<string, string> = {
      "Content-Type": mime,
      "Cache-Control": "public, max-age=12, stale-while-revalidate=20",
      "X-Content-Type-Options": "nosniff",
    };
    if (lastModified) {
      headers["Last-Modified"] = lastModified;
    }

    return new NextResponse(bytes, { status: 200, headers });
  } catch (err) {
    console.error("[GET /api/cameras/[id]/image]", err);
    return NextResponse.json(
      { error: "No se pudo obtener la imagen de la cámara." },
      { status: 502 }
    );
  }
}
