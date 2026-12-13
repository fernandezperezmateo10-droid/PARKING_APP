"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Car,
  CheckCircle2,
  Eye,
  MapPin,
  X,
} from "lucide-react";
import type { ParkingZoneDTO, ReportType } from "@/lib/types";
import { cn, VIGO_CENTER } from "@/lib/utils";

interface ReportModalProps {
  isOpen: boolean;
  zones: ParkingZoneDTO[];
  initialZoneId: number | null;
  pickedLocation: { lat: number; lng: number } | null;
  userLocation: { lat: number; lng: number } | null;
  onClose: () => void;
  onStartPickOnMap: () => void;
  onSubmitted: (payload: {
    reportType: ReportType;
    zoneName: string | null;
  }) => void;
}

const REPORT_OPTIONS: {
  type: ReportType;
  title: string;
  desc: string;
  icon: typeof CheckCircle2;
  activeClass: string;
}[] = [
  {
    type: "leaving_free",
    title: "Dejo plaza libre",
    desc: "Salgo ahora mismo",
    icon: CheckCircle2,
    activeClass: "border-emerald-500 bg-emerald-50 text-emerald-900 ring-1 ring-emerald-400",
  },
  {
    type: "spotted_free",
    title: "Hueco libre visto",
    desc: "Acabo de pasar y hay sitio",
    icon: Eye,
    activeClass: "border-teal-500 bg-teal-50 text-teal-900 ring-1 ring-teal-400",
  },
  {
    type: "just_parked",
    title: "Acabo de aparcar",
    desc: "Ocupé una plaza aquí",
    icon: Car,
    activeClass: "border-amber-500 bg-amber-50 text-amber-900 ring-1 ring-amber-400",
  },
  {
    type: "zone_full",
    title: "Zona completa",
    desc: "No se ve ningún hueco",
    icon: AlertTriangle,
    activeClass: "border-rose-500 bg-rose-50 text-rose-900 ring-1 ring-rose-400",
  },
];

export function ReportModal(props: ReportModalProps) {
  if (!props.isOpen) return null;
  const resetKey = `${props.initialZoneId ?? "none"}-${
    props.pickedLocation
      ? `${props.pickedLocation.lat.toFixed(5)},${props.pickedLocation.lng.toFixed(5)}`
      : "nopick"
  }`;
  return <ReportModalInner key={resetKey} {...props} />;
}

function ReportModalInner({
  zones,
  initialZoneId,
  pickedLocation,
  userLocation,
  onClose,
  onStartPickOnMap,
  onSubmitted,
}: ReportModalProps) {
  const [reportType, setReportType] = useState<ReportType>("leaving_free");
  const [zoneId, setZoneId] = useState<string>(() =>
    initialZoneId != null && !pickedLocation ? String(initialZoneId) : ""
  );
  const [spotsDelta, setSpotsDelta] = useState<number>(1);
  const [streetLabel, setStreetLabel] = useState("");
  const [note, setNote] = useState("");
  const [alias, setAlias] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedZone = zoneId
    ? zones.find((z) => z.id === Number.parseInt(zoneId, 10)) ?? null
    : null;

  const effectiveCoords = pickedLocation
    ? pickedLocation
    : selectedZone
      ? { lat: selectedZone.lat, lng: selectedZone.lng }
      : userLocation
        ? userLocation
        : { lat: VIGO_CENTER[0], lng: VIGO_CENTER[1] };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!selectedZone && !pickedLocation) {
      setError("Selecciona una zona de Vigo o marca un punto exacto en el mapa.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          zoneId: selectedZone ? selectedZone.id : null,
          reportType,
          spotsDelta,
          lat: effectiveCoords.lat,
          lng: effectiveCoords.lng,
          streetLabel: streetLabel.trim() || undefined,
          note: note.trim() || undefined,
          reporterAlias: alias.trim() || undefined,
          autoMatchZone: !selectedZone,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        zone?: { name: string } | null;
      };
      if (!res.ok) {
        setError(data.error ?? "No se pudo publicar el aviso.");
        return;
      }
      setNote("");
      setStreetLabel("");
      setSpotsDelta(1);
      onSubmitted({
        reportType,
        zoneName: data.zone?.name ?? selectedZone?.name ?? null,
      });
      onClose();
    } catch {
      setError("Error de conexión al enviar el aviso.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[1200] flex items-end sm:items-center justify-center bg-slate-950/45 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="report-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden max-h-[92dvh] flex flex-col"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div>
            <h2
              id="report-modal-title"
              className="text-base font-extrabold text-slate-900"
            >
              Avisar estado de plaza en Vigo
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tu aviso se muestra en el mapa durante 20 minutos.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex flex-col min-h-0 flex-1"
        >
          <div className="px-5 py-3.5 space-y-3 overflow-y-auto vp-scroll flex-1">
            {/* Report type */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                ¿Qué quieres reportar?
              </label>
              <div className="grid grid-cols-2 gap-2">
                {REPORT_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = reportType === opt.type;
                  return (
                    <button
                      key={opt.type}
                      type="button"
                      onClick={() => setReportType(opt.type)}
                      className={cn(
                        "flex items-start gap-2 rounded-xl border p-2.5 text-left transition-all",
                        active
                          ? opt.activeClass
                          : "border-slate-200 bg-white hover:bg-slate-50 text-slate-800"
                      )}
                    >
                      <Icon className="w-4 h-4 mt-0.5 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-bold leading-tight">
                          {opt.title}
                        </div>
                        <div className="text-[10px] opacity-75 mt-0.5 leading-tight">
                          {opt.desc}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Location selector */}
            <div className="space-y-1.5">
              <label
                htmlFor="report-zone"
                className="block text-xs font-bold text-slate-700"
              >
                Ubicación en Vigo
              </label>
              <select
                id="report-zone"
                value={zoneId}
                onChange={(e) => setZoneId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
              >
                <option value="">
                  {pickedLocation
                    ? `Punto en mapa (${pickedLocation.lat.toFixed(4)}, ${pickedLocation.lng.toFixed(4)})`
                    : "— Elige un parking o calle —"}
                </option>
                {zones.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.name} ({z.neighborhood})
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={onStartPickOnMap}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-blue-300 bg-blue-50/70 hover:bg-blue-100/70 text-blue-700 text-xs font-semibold py-1.5 transition-colors"
              >
                <MapPin className="w-3.5 h-3.5" />
                {pickedLocation
                  ? "Cambiar punto exacto en el mapa"
                  : "Marcar punto exacto en el mapa satélite"}
              </button>
            </div>

            {/* Spots count */}
            {reportType !== "zone_full" && (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Número de plazas
                </label>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setSpotsDelta(n)}
                      className={cn(
                        "flex-1 rounded-lg border py-1.5 text-xs font-bold tabular-nums transition-colors",
                        spotsDelta === n
                          ? "bg-slate-900 border-slate-900 text-white"
                          : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                      )}
                    >
                      {n}
                      {n === 5 ? "+" : ""}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Optional street reference & alias */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="report-street"
                  className="block text-[11.5px] font-bold text-slate-700 mb-1"
                >
                  Referencia{" "}
                  <span className="font-normal text-slate-400">(opcional)</span>
                </label>
                <input
                  id="report-street"
                  type="text"
                  value={streetLabel}
                  onChange={(e) => setStreetLabel(e.target.value)}
                  maxLength={140}
                  placeholder="Ej. Frente al nº 32"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="report-alias"
                  className="block text-[11.5px] font-bold text-slate-700 mb-1"
                >
                  Tu alias{" "}
                  <span className="font-normal text-slate-400">(opcional)</span>
                </label>
                <input
                  id="report-alias"
                  type="text"
                  value={alias}
                  onChange={(e) => setAlias(e.target.value)}
                  maxLength={40}
                  placeholder="Conductor/a de Vigo"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Optional note */}
            <div>
              <label
                htmlFor="report-note"
                className="block text-[11.5px] font-bold text-slate-700 mb-1"
              >
                Comentario{" "}
                <span className="font-normal text-slate-400">(opcional)</span>
              </label>
              <textarea
                id="report-note"
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={220}
                placeholder="Ej. Cabe un SUV, zona fácil de maniobrar..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none resize-none"
              />
            </div>

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                {error}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 px-5 py-3.5 border-t border-slate-100 bg-slate-50/70 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 py-2.5 text-xs font-semibold text-slate-700 transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-[1.6] rounded-xl bg-[#0B63F6] hover:bg-[#084EC4] disabled:opacity-60 py-2.5 text-xs font-bold text-white shadow-sm transition-colors"
            >
              {submitting ? "Publicando…" : "Publicar aviso"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
