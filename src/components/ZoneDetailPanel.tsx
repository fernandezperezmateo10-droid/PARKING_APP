"use client";

import { useEffect, useState } from "react";
import {
  Accessibility,
  ArrowLeft,
  Camera,
  Car,
  CheckCircle2,
  Clock,
  ExternalLink,
  Info,
  MapPin,
  Maximize2,
  MessageSquarePlus,
  Navigation,
  Phone,
  Radio,
  RefreshCw,
  Ruler,
  ShieldCheck,
  Star,
  ThumbsUp,
  XCircle,
  Zap,
} from "lucide-react";
import type {
  ParkedCarInfo,
  ParkingZoneDTO,
  ReportType,
  SpotReportDTO,
  TrafficCameraDTO,
  XerStatusDTO,
  ZoneDetailResponseDTO,
} from "@/lib/types";
import {
  buildGoogleMapsUrl,
  cn,
  formatDistance,
  formatMinutesRemaining,
  formatPrice,
  formatRelativeTime,
  getAvailabilityMeta,
  getReportTypeMeta,
  getZoneTypeMeta,
} from "@/lib/utils";
import { OccupancyChart } from "./OccupancyChart";

interface ZoneDetailPanelProps {
  zone: ParkingZoneDTO;
  clientId: string;
  userLocation: { lat: number; lng: number } | null;
  xerStatus: XerStatusDTO;
  parkedCar: ParkedCarInfo | null;
  onBack: () => void;
  onToggleFavorite: (zone: ParkingZoneDTO) => void;
  onQuickReport: (zone: ParkingZoneDTO, type: ReportType) => Promise<void>;
  onOpenReportModal: (zone: ParkingZoneDTO) => void;
  onOpenCamera: (camera: TrafficCameraDTO) => void;
  onSaveParkedCar: (zone: ParkingZoneDTO, note: string) => void;
  onClearParkedCar: () => void;
  onConfirmReport: (reportId: number) => Promise<SpotReportDTO | null>;
  refreshNonce: number;
}

export function ZoneDetailPanel({
  zone,
  clientId,
  userLocation,
  xerStatus,
  parkedCar,
  onBack,
  onToggleFavorite,
  onQuickReport,
  onOpenReportModal,
  onOpenCamera,
  onSaveParkedCar,
  onClearParkedCar,
  onConfirmReport,
  refreshNonce,
}: ZoneDetailPanelProps) {
  const [detail, setDetail] = useState<ZoneDetailResponseDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [quickBusy, setQuickBusy] = useState<ReportType | null>(null);
  const [confirmingId, setConfirmingId] = useState<number | null>(null);
  const [confirmedIds, setConfirmedIds] = useState<Set<number>>(new Set());
  const [activeCamIdx, setActiveCamIdx] = useState(0);
  const [camTick, setCamTick] = useState(() => Date.now());
  const [camError, setCamError] = useState(false);
  const [showParkNote, setShowParkNote] = useState(false);
  const [parkNote, setParkNote] = useState("");

  useEffect(() => {
    let cancelled = false;

    const params = new URLSearchParams();
    if (clientId) params.set("clientId", clientId);
    if (userLocation) {
      params.set("lat", String(userLocation.lat));
      params.set("lng", String(userLocation.lng));
    }

    fetch(`/api/zones/${zone.id}?${params.toString()}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("HTTP error"))))
      .then((data: ZoneDetailResponseDTO) => {
        if (!cancelled) {
          setDetail(data);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [zone.id, clientId, userLocation, refreshNonce]);

  const currentZone = detail?.zone ?? zone;
  const avail = getAvailabilityMeta(currentZone.availability);
  const typeMeta = getZoneTypeMeta(currentZone.type);
  const isLive = currentZone.dataSource === "vigo_live";
  const freePct = Math.max(
    0,
    Math.min(
      100,
      Math.round(
        (currentZone.availableSpots / Math.max(1, currentZone.totalSpots)) * 100
      )
    )
  );
  const isParkedHere = parkedCar?.zoneId === currentZone.id;
  const nearbyCameras = detail?.nearbyCameras ?? [];
  const activeCam = nearbyCameras[activeCamIdx] ?? null;
  const reports = detail?.reports ?? [];
  const currentHour = detail?.currentMadridHour ?? xerStatus.madridHour;

  const handleQuick = async (type: ReportType) => {
    setQuickBusy(type);
    try {
      await onQuickReport(currentZone, type);
    } finally {
      setQuickBusy(null);
    }
  };

  const handleConfirm = async (reportId: number) => {
    if (confirmedIds.has(reportId) || confirmingId === reportId) return;
    setConfirmingId(reportId);
    try {
      const updated = await onConfirmReport(reportId);
      if (updated) {
        setConfirmedIds((prev) => new Set(prev).add(reportId));
        setDetail((prev) =>
          prev
            ? {
                ...prev,
                reports: prev.reports.map((r) =>
                  r.id === reportId ? updated : r
                ),
              }
            : prev
        );
      }
    } finally {
      setConfirmingId(null);
    }
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Scrollable body */}
      <div className="flex-1 overflow-y-auto vp-scroll">
        {/* Hero photo */}
        <div className="relative h-40 w-full overflow-hidden rounded-t-2xl bg-slate-200">
          <img
            src={typeMeta.image}
            alt={typeMeta.label}
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/20 to-slate-950/35" />

          {/* Top controls */}
          <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/95 backdrop-blur-md px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-md hover:bg-white transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Volver
            </button>
            <button
              type="button"
              onClick={() => onToggleFavorite(currentZone)}
              aria-label={
                currentZone.isFavorite
                  ? "Quitar de favoritos"
                  : "Guardar en favoritos"
              }
              className={cn(
                "inline-flex items-center justify-center w-8 h-8 rounded-full backdrop-blur-md shadow-md transition-colors",
                currentZone.isFavorite
                  ? "bg-amber-400 text-slate-950"
                  : "bg-white/95 text-slate-700 hover:text-amber-500"
              )}
            >
              <Star
                className="w-4 h-4"
                fill={currentZone.isFavorite ? "currentColor" : "none"}
              />
            </button>
          </div>

          {/* Bottom source badge + title */}
          <div className="absolute bottom-3 left-3.5 right-3.5">
            <div className="flex items-center gap-1.5 mb-1">
              {isLive ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/95 px-2 py-0.5 text-[10.5px] font-bold text-white shadow-sm">
                  <Radio className="w-2.5 h-2.5" />
                  Sensor oficial · Concello de Vigo
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-900/80 backdrop-blur-sm px-2 py-0.5 text-[10.5px] font-semibold text-white">
                  {typeMeta.label} · Estimación + comunidad
                </span>
              )}
            </div>
            <h2 className="text-[17px] font-extrabold text-white leading-tight tracking-tight">
              {currentZone.name}
            </h2>
          </div>
        </div>

        <div className="p-4 space-y-4">
          {/* Address & distance */}
          <div className="flex items-start gap-2 text-xs text-slate-600">
            <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <span>{currentZone.address}</span>
              {currentZone.distanceMeters != null && (
                <span className="text-slate-400 tabular-nums">
                  {" "}
                  · a {formatDistance(currentZone.distanceMeters)}
                </span>
              )}
            </div>
          </div>

          {/* Live availability card */}
          <div
            className={cn(
              "rounded-xl border p-3.5",
              avail.bgClass,
              avail.borderClass
            )}
          >
            <div className="flex items-end justify-between gap-3">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                  {isLive ? "Plazas libres ahora" : "Plazas libres estimadas"}
                </div>
                <div className="flex items-baseline gap-1.5 mt-0.5">
                  <span
                    className={cn(
                      "text-3xl font-extrabold tabular-nums tracking-tight leading-none",
                      avail.textClass
                    )}
                  >
                    {!isLive && "~"}
                    {currentZone.availableSpots}
                  </span>
                  <span className="text-xs font-medium text-slate-600 tabular-nums">
                    de {currentZone.totalSpots} ({currentZone.occupancyPct}%
                    ocupado)
                  </span>
                </div>
              </div>
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full bg-white/90 border px-2.5 py-1 text-[11px] font-bold",
                  avail.textClass,
                  avail.borderClass
                )}
              >
                <span className={cn("w-1.5 h-1.5 rounded-full", avail.dotClass)} />
                {avail.label}
              </span>
            </div>

            <div className="mt-3 h-2 w-full rounded-full bg-white/80 overflow-hidden">
              <div
                className={cn(
                  "h-full rounded-full transition-all duration-500",
                  avail.barClass
                )}
                style={{ width: `${Math.max(4, freePct)}%` }}
              />
            </div>

            <div className="mt-2 flex items-center justify-between text-[11px] text-slate-600">
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="w-3 h-3 text-slate-500" />
                Fiabilidad {currentZone.confidencePct}%
              </span>
              <span className="tabular-nums">
                {formatRelativeTime(
                  currentZone.sourceTimestamp ?? currentZone.lastUpdatedAt
                )}
              </span>
            </div>
          </div>

          {/* XER live schedule banner */}
          {currentZone.type === "xer_blue" && (
            <div
              className={cn(
                "flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-xs",
                xerStatus.isActive
                  ? "bg-sky-50 border-sky-200 text-sky-900"
                  : "bg-emerald-50 border-emerald-200 text-emerald-900"
              )}
            >
              <Info className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">{xerStatus.label}</div>
                <div className="text-[11px] opacity-85">{xerStatus.detail}</div>
              </div>
            </div>
          )}

          {/* Primary actions */}
          <div className="grid grid-cols-2 gap-2">
            <a
              href={buildGoogleMapsUrl(currentZone.lat, currentZone.lng)}
              target="_blank"
              rel="noopener noreferrer"
              className="col-span-2 inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B63F6] hover:bg-[#084EC4] text-white font-semibold text-xs py-2.5 px-4 shadow-sm transition-colors"
            >
              <Navigation className="w-3.5 h-3.5" />
              Cómo llegar en coche
              <ExternalLink className="w-3 h-3 opacity-75" />
            </a>

            <button
              type="button"
              disabled={quickBusy !== null}
              onClick={() => handleQuick("leaving_free")}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold text-xs py-2 px-2.5 transition-colors disabled:opacity-50"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {quickBusy === "leaving_free" ? "Enviando…" : "Dejo plaza libre"}
            </button>

            <button
              type="button"
              disabled={quickBusy !== null}
              onClick={() => handleQuick("just_parked")}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 font-semibold text-xs py-2 px-2.5 transition-colors disabled:opacity-50"
            >
              <XCircle className="w-3.5 h-3.5" />
              {quickBusy === "just_parked" ? "Enviando…" : "Acabo de aparcar"}
            </button>
          </div>

          {/* Save parked car */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
            {isParkedHere ? (
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
                    <Car className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900">
                      Tu coche está guardado aquí
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {parkedCar?.note
                        ? parkedCar.note
                        : `Guardado ${formatRelativeTime(parkedCar?.savedAt)}`}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClearParkedCar}
                  className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 shrink-0 px-2 py-1 rounded-lg hover:bg-rose-50"
                >
                  Retirar
                </button>
              </div>
            ) : showParkNote ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onSaveParkedCar(currentZone, parkNote.trim());
                  setShowParkNote(false);
                }}
                className="space-y-2"
              >
                <label className="block text-[11px] font-semibold text-slate-700">
                  Nota opcional (ej. Planta -2, plaza 44)
                </label>
                <input
                  type="text"
                  value={parkNote}
                  onChange={(e) => setParkNote(e.target.value)}
                  maxLength={80}
                  placeholder="Planta, columna o referencia..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                />
                <div className="flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowParkNote(false)}
                    className="rounded-lg px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-200/70"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-indigo-600 hover:bg-indigo-700 px-3 py-1 text-[11px] font-semibold text-white"
                  >
                    Guardar ubicación
                  </button>
                </div>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setShowParkNote(true)}
                className="w-full flex items-center justify-between text-xs font-semibold text-slate-700 hover:text-indigo-700 transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <Car className="w-4 h-4 text-indigo-600" />
                  Guardar dónde aparqué mi coche
                </span>
                <span className="text-[11px] text-indigo-600">
                  {currentZone.type === "xer_blue" ? "+ aviso 2 h" : "Marcar"}
                </span>
              </button>
            )}
          </div>

          {/* Info grid */}
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-slate-200/90 bg-white p-2.5">
              <div className="text-[10.5px] font-medium text-slate-400">
                Tarifa
              </div>
              <div className="text-xs font-bold text-slate-900 mt-0.5 tabular-nums">
                {formatPrice(
                  currentZone.pricePerHour,
                  currentZone.type,
                  xerStatus.isActive
                )}
              </div>
              {currentZone.priceNote && (
                <div className="text-[10px] text-slate-500 mt-0.5 line-clamp-2">
                  {currentZone.priceNote}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200/90 bg-white p-2.5">
              <div className="flex items-center gap-1 text-[10.5px] font-medium text-slate-400">
                <Clock className="w-3 h-3" />
                Horario
              </div>
              <div className="text-xs font-bold text-slate-900 mt-0.5">
                {currentZone.schedule}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/90 bg-white p-2.5">
              <div className="flex items-center gap-1 text-[10.5px] font-medium text-slate-400">
                <Ruler className="w-3 h-3" />
                {currentZone.maxHeightM ? "Gálibo máx." : "Tipo de acceso"}
              </div>
              <div className="text-xs font-bold text-slate-900 mt-0.5 tabular-nums">
                {currentZone.maxHeightM
                  ? `${currentZone.maxHeightM.toFixed(2).replace(".", ",")} m`
                  : "Al aire libre"}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/90 bg-white p-2.5">
              <div className="text-[10.5px] font-medium text-slate-400">
                Servicios
              </div>
              <div className="flex flex-wrap items-center gap-1.5 mt-1">
                {currentZone.hasEv && (
                  <span className="inline-flex items-center gap-0.5 rounded-md bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700">
                    <Zap className="w-2.5 h-2.5" /> EV
                  </span>
                )}
                {currentZone.hasPmr && (
                  <span className="inline-flex items-center gap-0.5 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                    <Accessibility className="w-2.5 h-2.5" /> PMR
                  </span>
                )}
                {currentZone.is24h && (
                  <span className="inline-flex items-center rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                    24 h
                  </span>
                )}
              </div>
            </div>
          </div>

          {currentZone.phone && (
            <a
              href={`tel:${currentZone.phone.replace(/\s+/g, "")}`}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-blue-600"
            >
              <Phone className="w-3.5 h-3.5" />
              {currentZone.phone}
            </a>
          )}

          {/* Nearby live municipal traffic camera */}
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-3 py-2.5 border-b border-slate-100">
              <div className="flex items-center gap-1.5 min-w-0">
                <Camera className="w-3.5 h-3.5 text-slate-700 shrink-0" />
                <span className="text-xs font-bold text-slate-900 truncate">
                  Cámara de tráfico cercana
                </span>
              </div>
              {activeCam && (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setCamError(false);
                      setCamTick(Date.now());
                    }}
                    title="Actualizar captura"
                    className="p-1 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenCamera(activeCam)}
                    title="Ampliar cámara"
                    className="p-1 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {loading ? (
              <div className="h-36 bg-slate-100 animate-pulse" />
            ) : activeCam ? (
              <div>
                <button
                  type="button"
                  onClick={() => onOpenCamera(activeCam)}
                  className="relative block w-full h-36 bg-slate-900 overflow-hidden group"
                >
                  {!camError ? (
                    <img
                      key={`${activeCam.id}-${camTick}`}
                      src={`${activeCam.imageUrl}?t=${camTick}`}
                      alt={`Cámara ${activeCam.name}`}
                      onError={() => setCamError(true)}
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-slate-300 text-xs px-4 text-center">
                      <Camera className="w-5 h-5 mb-1.5 opacity-60" />
                      <span>Cámara temporalmente sin señal</span>
                    </div>
                  )}
                  <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-full bg-slate-950/75 backdrop-blur-sm px-2 py-0.5 text-[10px] font-semibold text-white">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                    DIRECTO · Concello de Vigo
                  </span>
                  <span className="absolute bottom-2 left-2 right-2 flex items-center justify-between text-[10.5px] font-medium text-white bg-slate-950/65 backdrop-blur-sm rounded-lg px-2 py-1">
                    <span className="truncate">{activeCam.name}</span>
                    {activeCam.distanceMeters != null && (
                      <span className="tabular-nums shrink-0 ml-2 text-slate-200">
                        {formatDistance(activeCam.distanceMeters)}
                      </span>
                    )}
                  </span>
                </button>
                {nearbyCameras.length > 1 && (
                  <div className="flex items-center gap-1.5 p-2 bg-slate-50 border-t border-slate-100">
                    {nearbyCameras.map((c, idx) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setActiveCamIdx(idx);
                          setCamError(false);
                          setCamTick(Date.now());
                        }}
                        className={cn(
                          "flex-1 truncate rounded-lg px-2 py-1 text-[10.5px] font-semibold transition-colors",
                          idx === activeCamIdx
                            ? "bg-slate-900 text-white"
                            : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-100"
                        )}
                      >
                        {c.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="px-3 py-4 text-center text-[11.5px] text-slate-500">
                No hay cámaras municipales a menos de 1,5 km.
              </div>
            )}
          </div>

          {/* 24h Occupancy forecast */}
          <div className="rounded-xl border border-slate-200 bg-white p-3">
            <div className="flex items-center justify-between mb-1">
              <h3 className="text-xs font-bold text-slate-900">
                Ocupación habitual (24 h)
              </h3>
              <span className="text-[10.5px] font-medium text-blue-600 tabular-nums">
                Ahora: {String(currentHour).padStart(2, "0")}:00
              </span>
            </div>
            <p className="text-[10.5px] text-slate-500 mb-2">
              Previsión orientativa en hora local de Vigo (CET/CEST).
            </p>
            <OccupancyChart
              hourlyProfile={currentZone.hourlyProfile}
              currentHour={currentHour}
            />
          </div>

          {/* Community reports */}
          <div className="rounded-xl border border-slate-200 bg-white p-3">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <h3 className="text-xs font-bold text-slate-900">
                Avisos de conductores
              </h3>
              <button
                type="button"
                onClick={() => onOpenReportModal(currentZone)}
                className="inline-flex items-center gap-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 px-2 py-1 text-[11px] font-semibold transition-colors"
              >
                <MessageSquarePlus className="w-3 h-3" />
                Añadir aviso
              </button>
            </div>

            {loading ? (
              <div className="space-y-2">
                <div className="h-12 rounded-lg bg-slate-100 animate-pulse" />
                <div className="h-12 rounded-lg bg-slate-100 animate-pulse" />
              </div>
            ) : reports.length === 0 ? (
              <div className="rounded-lg bg-slate-50 border border-dashed border-slate-200 px-3 py-4 text-center text-[11.5px] text-slate-500">
                Aún no hay avisos recientes aquí. ¿Ves un hueco libre o sales
                ahora? ¡Ayuda a otros conductores en Vigo!
              </div>
            ) : (
              <div className="space-y-2">
                {reports.map((r) => {
                  const meta = getReportTypeMeta(r.reportType);
                  const alreadyConfirmed = confirmedIds.has(r.id);
                  return (
                    <div
                      key={r.id}
                      className={cn(
                        "rounded-lg border p-2.5 text-xs",
                        r.isActive
                          ? "bg-white border-slate-200"
                          : "bg-slate-50 border-slate-100 opacity-70"
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={cn(
                            "inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold",
                            meta.bgClass,
                            meta.textClass,
                            meta.borderClass
                          )}
                        >
                          {meta.label}
                          {r.spotsDelta > 1 ? ` (${r.spotsDelta})` : ""}
                        </span>
                        <span className="text-[10px] text-slate-400 tabular-nums">
                          {formatRelativeTime(r.createdAt)}
                        </span>
                      </div>
                      {r.note && (
                        <p className="text-[11.5px] text-slate-700 mt-1.5 leading-snug">
                          “{r.note}”
                        </p>
                      )}
                      <div className="mt-2 flex items-center justify-between text-[10.5px] text-slate-500">
                        <span className="truncate">
                          {r.reporterAlias} ·{" "}
                          {r.isActive
                            ? formatMinutesRemaining(r.expiresAt)
                            : "Caducado"}
                        </span>
                        {r.isActive && (
                          <button
                            type="button"
                            disabled={alreadyConfirmed || confirmingId === r.id}
                            onClick={() => handleConfirm(r.id)}
                            className={cn(
                              "inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-semibold transition-colors tabular-nums shrink-0",
                              alreadyConfirmed
                                ? "bg-blue-50 text-blue-700"
                                : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                            )}
                          >
                            <ThumbsUp className="w-2.5 h-2.5" />
                            {alreadyConfirmed ? "Confirmado" : "Confirmar"} (
                            {r.confirmations})
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
