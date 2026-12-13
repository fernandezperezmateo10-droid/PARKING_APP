"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  Car,
  ChevronDown,
  ChevronUp,
  Crosshair,
  HelpCircle,
  Info,
  Layers,
  List,
  Map as MapIcon,
  MapPin,
  Maximize2,
  MessageSquare,
  Minus,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Star,
  ThumbsUp,
  X,
  Zap,
} from "lucide-react";
import type {
  MapLayerMode,
  ParkedCarInfo,
  ParkingZoneDTO,
  ReportType,
  SpotReportDTO,
  SyncStatusDTO,
  TrafficCameraDTO,
  XerStatusDTO,
  ZonesResponseDTO,
  ZonesSummaryDTO,
} from "@/lib/types";
import {
  VIGO_NEIGHBORHOODS,
  cn,
  formatMinutesRemaining,
  formatNumberEs,
  formatRelativeTime,
  getReportTypeMeta,
  getXerStatus,
  isInsideVigo,
} from "@/lib/utils";
import { BrandLogo } from "./BrandLogo";
import { CameraModal } from "./CameraModal";
import { HowItWorksModal } from "./HowItWorksModal";
import { ReportModal } from "./ReportModal";
import type { MapCommand } from "./VigoMap";
import { ZoneCard } from "./ZoneCard";
import { ZoneDetailPanel } from "./ZoneDetailPanel";

const VigoMap = dynamic(() => import("./VigoMap"), {
  ssr: false,
  loading: () => (
    <div className="h-full w-full bg-slate-200 flex items-center justify-center">
      <div className="flex flex-col items-center gap-3 text-slate-600">
        <div className="w-9 h-9 rounded-full border-3 border-blue-600 border-t-transparent animate-spin" />
        <span className="text-xs font-semibold">
          Cargando mapa satélite de Vigo…
        </span>
      </div>
    </div>
  ),
});

type FilterChip =
  | "all"
  | "live"
  | "underground"
  | "xer_blue"
  | "free_always"
  | "ev"
  | "favorites";

type SortMode = "smart" | "distance" | "available" | "price";

const FILTER_CHIPS: { id: FilterChip; label: string }[] = [
  { id: "all", label: "Todos" },
  { id: "live", label: "En vivo" },
  { id: "underground", label: "Subterráneo" },
  { id: "xer_blue", label: "Zona XER" },
  { id: "free_always", label: "Gratis" },
  { id: "ev", label: "Carga EV" },
  { id: "favorites", label: "Favoritos" },
];

const DEFAULT_SUMMARY: ZonesSummaryDTO = {
  totalZones: 0,
  totalAvailable: 0,
  totalCapacity: 0,
  liveZonesCount: 12,
  freeZonesCount: 10,
  activeReportsCount: 0,
};

const DEFAULT_SYNC: SyncStatusDTO = {
  lastSyncedAt: null,
  status: "idle",
  message: "Conectando con Concello de Vigo…",
  updatedCount: 0,
};

function getOrCreateClientId(): string {
  const key = "vigopark_client_id";
  try {
    const existing = window.localStorage.getItem(key);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) return existing;
    const id =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `vp_${Math.random().toString(36).slice(2)}_${Date.now().toString(36)}`;
    window.localStorage.setItem(key, id);
    return id;
  } catch {
    return "vp_guest_session";
  }
}

export function VigoParkApp() {
  const [clientId, setClientId] = useState<string>("");
  const [zones, setZones] = useState<ParkingZoneDTO[]>([]);
  const [allZones, setAllZones] = useState<ParkingZoneDTO[]>([]);
  const [reports, setReports] = useState<SpotReportDTO[]>([]);
  const [cameras, setCameras] = useState<TrafficCameraDTO[]>([]);
  const [summary, setSummary] = useState<ZonesSummaryDTO>(DEFAULT_SUMMARY);
  const [sync, setSync] = useState<SyncStatusDTO>(DEFAULT_SYNC);
  const [xerStatus, setXerStatus] = useState<XerStatusDTO>(() => getXerStatus());

  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Filters & navigation
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<FilterChip>("all");
  const [neighborhood, setNeighborhood] = useState<string>("all");
  const [sort, setSort] = useState<SortMode>("smart");
  const [sidebarTab, setSidebarTab] = useState<"zones" | "reports">("zones");

  // Map state
  const [layerMode, setLayerMode] = useState<MapLayerMode>("hybrid");
  const [showCameras, setShowCameras] = useState(false);
  const [showReports, setShowReports] = useState(true);
  const [selectedZoneId, setSelectedZoneId] = useState<number | null>(null);
  const [hoveredZoneId, setHoveredZoneId] = useState<number | null>(null);
  const [activeReport, setActiveReport] = useState<SpotReportDTO | null>(null);
  const [activeCamera, setActiveCamera] = useState<TrafficCameraDTO | null>(
    null
  );
  const [userLocation, setUserLocation] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [locating, setLocating] = useState(false);
  const [mapCommand, setMapCommand] = useState<MapCommand | null>(null);
  const cmdNonce = useRef(0);

  // Modals & pin-drop
  const [isHowOpen, setIsHowOpen] = useState(false);
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [reportInitialZoneId, setReportInitialZoneId] = useState<number | null>(
    null
  );
  const [isPickingLocation, setIsPickingLocation] = useState(false);
  const [pickedLocation, setPickedLocation] = useState<{
    lat: number;
    lng: number;
  } | null>(null);

  // Mobile sheet state
  const [mobileSheet, setMobileSheet] = useState<"peek" | "open">("peek");

  // Parked car tracker
  const [parkedCar, setParkedCar] = useState<ParkedCarInfo | null>(null);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());

  // Detail panel refresh nonce
  const [detailNonce, setDetailNonce] = useState(0);

  // Toast
  const [toast, setToast] = useState<{
    text: string;
    tone: "ok" | "warn" | "info";
  } | null>(null);
  const toastTimer = useRef<number | null>(null);

  const showToast = useCallback(
    (text: string, tone: "ok" | "warn" | "info" = "ok") => {
      setToast({ text, tone });
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
      toastTimer.current = window.setTimeout(() => setToast(null), 3600);
    },
    []
  );

  const sendMapCommand = useCallback(
    (
      cmd:
        | {
            type: "flyTo";
            lat: number;
            lng: number;
            zoom?: number;
            offsetSidebar?: boolean;
          }
        | { type: "zoomIn" }
        | { type: "zoomOut" }
        | { type: "reset" }
    ) => {
      cmdNonce.current += 1;
      setMapCommand({ ...cmd, nonce: cmdNonce.current });
    },
    []
  );

  // Init clientId & parked car from localStorage (async callback to avoid sync cascading render)
  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      if (!active) return;
      setClientId(getOrCreateClientId());
      try {
        const saved = window.localStorage.getItem("vigopark_parked_car");
        if (saved) {
          const parsed = JSON.parse(saved) as ParkedCarInfo;
          if (
            parsed &&
            typeof parsed.lat === "number" &&
            typeof parsed.lng === "number"
          ) {
            setParkedCar(parsed);
          }
        }
      } catch {
        // ignore
      }
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, []);

  // Minute ticker for parked car & relative labels
  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  // Debounce search input
  useEffect(() => {
    const id = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 220);
    return () => window.clearTimeout(id);
  }, [searchInput]);

  // Fetch zones
  const fetchZones = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (!opts?.silent) setLoading(true);
      try {
        const params = new URLSearchParams();
        if (debouncedQuery) params.set("q", debouncedQuery);
        if (neighborhood !== "all") params.set("neighborhood", neighborhood);
        if (activeFilter === "live") params.set("onlyLive", "true");
        else if (activeFilter === "ev") params.set("hasEv", "true");
        else if (activeFilter === "favorites")
          params.set("favoritesOnly", "true");
        else if (activeFilter !== "all") params.set("type", activeFilter);
        if (sort) params.set("sort", sort);
        if (clientId) params.set("clientId", clientId);
        if (userLocation) {
          params.set("lat", String(userLocation.lat));
          params.set("lng", String(userLocation.lng));
        }

        const res = await fetch(`/api/zones?${params.toString()}`, {
          cache: "no-store",
        });
        if (!res.ok) throw new Error("No se pudieron cargar los datos");
        const data = (await res.json()) as ZonesResponseDTO;
        setZones(data.zones);
        setSummary(data.summary);
        setSync(data.sync);
        setXerStatus(data.xerStatus);
        setErrorMsg(null);

        // Keep unfiltered snapshot for ReportModal dropdown
        if (
          !debouncedQuery &&
          neighborhood === "all" &&
          activeFilter === "all"
        ) {
          setAllZones(data.zones);
        }
      } catch {
        setErrorMsg("No se pudo conectar con el servidor de VigoPark.");
      } finally {
        if (!opts?.silent) setLoading(false);
      }
    },
    [debouncedQuery, neighborhood, activeFilter, sort, clientId, userLocation]
  );

  const fetchReports = useCallback(async () => {
    try {
      const res = await fetch("/api/reports", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { reports: SpotReportDTO[] };
      setReports(data.reports);
    } catch {
      // silent
    }
  }, []);



  // Initial load for cameras + reports
  useEffect(() => {
    let cancelled = false;
    fetch("/api/cameras", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { cameras: TrafficCameraDTO[] } | null) => {
        if (!cancelled && data?.cameras) setCameras(data.cameras);
      })
      .catch(() => undefined);

    fetch("/api/reports", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { reports: SpotReportDTO[] } | null) => {
        if (!cancelled && data?.reports) setReports(data.reports);
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, []);

  // Refetch zones whenever filters/clientId change
  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams();
    if (debouncedQuery) params.set("q", debouncedQuery);
    if (neighborhood !== "all") params.set("neighborhood", neighborhood);
    if (activeFilter === "live") params.set("onlyLive", "true");
    else if (activeFilter === "ev") params.set("hasEv", "true");
    else if (activeFilter === "favorites")
      params.set("favoritesOnly", "true");
    else if (activeFilter !== "all") params.set("type", activeFilter);
    if (sort) params.set("sort", sort);
    if (clientId) params.set("clientId", clientId);
    if (userLocation) {
      params.set("lat", String(userLocation.lat));
      params.set("lng", String(userLocation.lng));
    }

    fetch(`/api/zones?${params.toString()}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("HTTP error"))))
      .then((data: ZonesResponseDTO) => {
        if (cancelled) return;
        setZones(data.zones);
        setSummary(data.summary);
        setSync(data.sync);
        setXerStatus(data.xerStatus);
        setErrorMsg(null);
        setLoading(false);
        if (
          !debouncedQuery &&
          neighborhood === "all" &&
          activeFilter === "all"
        ) {
          setAllZones(data.zones);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setErrorMsg("No se pudo conectar con el servidor de VigoPark.");
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [debouncedQuery, neighborhood, activeFilter, sort, clientId, userLocation]);

  // Also ensure allZones is populated even if user loads with a filter
  useEffect(() => {
    if (allZones.length > 0) return;
    fetch("/api/zones?sort=name", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: ZonesResponseDTO | null) => {
        if (d?.zones) setAllZones(d.zones);
      })
      .catch(() => undefined);
  }, [allZones.length]);

  // Background polling every 35s
  useEffect(() => {
    const id = window.setInterval(() => {
      void fetchZones({ silent: true });
      void fetchReports();
    }, 35_000);
    return () => window.clearInterval(id);
  }, [fetchZones, fetchReports]);

  const selectedZone = useMemo(() => {
    if (selectedZoneId == null) return null;
    return (
      zones.find((z) => z.id === selectedZoneId) ??
      allZones.find((z) => z.id === selectedZoneId) ??
      null
    );
  }, [selectedZoneId, zones, allZones]);

  const handleManualSync = async () => {
    if (syncing) return;
    setSyncing(true);
    try {
      const res = await fetch("/api/sync/vigo", { method: "POST" });
      const data = (await res.json()) as {
        ok?: boolean;
        sync?: SyncStatusDTO;
      };
      if (data.sync) setSync(data.sync);
      await Promise.all([fetchZones({ silent: true }), fetchReports()]);
      setDetailNonce((n) => n + 1);
      showToast(
        data.sync?.status === "ok"
          ? "Datos actualizados desde Concello de Vigo"
          : "Actualizado con los últimos datos disponibles",
        data.sync?.status === "ok" ? "ok" : "info"
      );
    } catch {
      showToast("No se pudo sincronizar ahora mismo", "warn");
    } finally {
      setSyncing(false);
    }
  };

  const handleSelectZone = useCallback(
    (zone: ParkingZoneDTO) => {
      setSelectedZoneId(zone.id);
      setActiveReport(null);
      setMobileSheet("open");
      sendMapCommand({
        type: "flyTo",
        lat: zone.lat,
        lng: zone.lng,
        zoom: 16,
        offsetSidebar: true,
      });
    },
    [sendMapCommand]
  );

  const handleSelectNeighborhood = (id: string) => {
    setNeighborhood(id);
    setSelectedZoneId(null);
    const found = VIGO_NEIGHBORHOODS.find((n) => n.id === id);
    if (found) {
      sendMapCommand({
        type: "flyTo",
        lat: found.center[0],
        lng: found.center[1],
        zoom: found.zoom,
        offsetSidebar: true,
      });
    }
  };

  const handleLocateMe = () => {
    if (!("geolocation" in navigator)) {
      showToast("Tu navegador no permite geolocalización.", "warn");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const { latitude, longitude } = pos.coords;
        if (!isInsideVigo(latitude, longitude)) {
          showToast(
            "Estás fuera de Vigo. Mostrando distancias desde el centro (Porta do Sol).",
            "info"
          );
          sendMapCommand({ type: "reset" });
          return;
        }
        setUserLocation({ lat: latitude, lng: longitude });
        setSort("distance");
        sendMapCommand({
          type: "flyTo",
          lat: latitude,
          lng: longitude,
          zoom: 16,
          offsetSidebar: true,
        });
        showToast("Ubicación detectada en Vigo", "ok");
      },
      () => {
        setLocating(false);
        showToast(
          "No se pudo obtener tu ubicación. Usando el centro de Vigo.",
          "info"
        );
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleToggleFavorite = async (zone: ParkingZoneDTO) => {
    const cid = clientId || getOrCreateClientId();
    if (!clientId) setClientId(cid);
    const nextFav = !zone.isFavorite;

    // Optimistic update
    const patch = (list: ParkingZoneDTO[]) =>
      list.map((z) => (z.id === zone.id ? { ...z, isFavorite: nextFav } : z));
    setZones(patch);
    setAllZones(patch);

    try {
      const res = await fetch("/api/favorites", {
        method: nextFav ? "POST" : "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clientId: cid, zoneId: zone.id }),
      });
      if (!res.ok) throw new Error("fail");
      setDetailNonce((n) => n + 1);
      if (activeFilter === "favorites") {
        void fetchZones({ silent: true });
      }
      showToast(
        nextFav ? "Guardado en favoritos" : "Quitado de favoritos",
        "info"
      );
    } catch {
      // Revert
      const revert = (list: ParkingZoneDTO[]) =>
        list.map((z) =>
          z.id === zone.id ? { ...z, isFavorite: !nextFav } : z
        );
      setZones(revert);
      setAllZones(revert);
      showToast("No se pudo actualizar favoritos", "warn");
    }
  };

  const handleQuickReport = async (zone: ParkingZoneDTO, type: ReportType) => {
    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          zoneId: zone.id,
          reportType: type,
          spotsDelta: 1,
          lat: zone.lat,
          lng: zone.lng,
          streetLabel: zone.name,
        }),
      });
      if (!res.ok) throw new Error("fail");
      await Promise.all([fetchZones({ silent: true }), fetchReports()]);
      setDetailNonce((n) => n + 1);
      showToast(
        type === "leaving_free"
          ? "¡Gracias! Plaza libre avisada en " + zone.name
          : "Aviso registrado en " + zone.name,
        "ok"
      );
    } catch {
      showToast("No se pudo enviar el aviso", "warn");
    }
  };

  const handleConfirmReport = async (
    reportId: number
  ): Promise<SpotReportDTO | null> => {
    try {
      const res = await fetch(`/api/reports/${reportId}/confirm`, {
        method: "PATCH",
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { report: SpotReportDTO };
      setReports((prev) =>
        prev.map((r) => (r.id === reportId ? data.report : r))
      );
      if (activeReport?.id === reportId) setActiveReport(data.report);
      showToast("Aviso confirmado (+5 min de vigencia)", "ok");
      return data.report;
    } catch {
      showToast("No se pudo confirmar el aviso", "warn");
      return null;
    }
  };

  const handleSaveParkedCar = (zone: ParkingZoneDTO, note: string) => {
    const info: ParkedCarInfo = {
      lat: zone.lat,
      lng: zone.lng,
      label: zone.name,
      zoneId: zone.id,
      isXer: zone.type === "xer_blue",
      note,
      savedAt: new Date().toISOString(),
    };
    setParkedCar(info);
    try {
      window.localStorage.setItem("vigopark_parked_car", JSON.stringify(info));
    } catch {
      // ignore
    }
    showToast("Ubicación de tu coche guardada", "ok");
  };

  const handleClearParkedCar = () => {
    setParkedCar(null);
    try {
      window.localStorage.removeItem("vigopark_parked_car");
    } catch {
      // ignore
    }
    showToast("Marca de coche retirada", "info");
  };

  const parkedElapsedText = useMemo(() => {
    if (!parkedCar) return "";
    const elapsedMin = Math.max(
      0,
      Math.floor((nowTick - new Date(parkedCar.savedAt).getTime()) / 60_000)
    );
    if (parkedCar.isXer && xerStatus.isActive) {
      const left = 120 - elapsedMin;
      if (left <= 0) return "Límite XER 2 h superado";
      return `XER: quedan ${left} min`;
    }
    if (elapsedMin < 60) return `Hace ${elapsedMin} min`;
    const h = Math.floor(elapsedMin / 60);
    const m = elapsedMin % 60;
    return `Hace ${h} h ${m} min`;
  }, [parkedCar, nowTick, xerStatus.isActive]);

  const openReportModal = (zone?: ParkingZoneDTO | null) => {
    setReportInitialZoneId(zone ? zone.id : null);
    if (zone) setPickedLocation(null);
    setIsReportOpen(true);
  };

  const handleStartPickOnMap = () => {
    setIsReportOpen(false);
    setIsPickingLocation(true);
    setMobileSheet("peek");
  };

  const handlePickLocation = (lat: number, lng: number) => {
    setPickedLocation({ lat, lng });
    setReportInitialZoneId(null);
    setIsPickingLocation(false);
    setIsReportOpen(true);
  };

  // Shared sidebar/sheet content (list or detail)
  const renderPanelContent = () => {
    if (selectedZone) {
      return (
        <ZoneDetailPanel
          key={selectedZone.id}
          zone={selectedZone}
          clientId={clientId}
          userLocation={userLocation}
          xerStatus={xerStatus}
          parkedCar={parkedCar}
          onBack={() => setSelectedZoneId(null)}
          onToggleFavorite={handleToggleFavorite}
          onQuickReport={handleQuickReport}
          onOpenReportModal={(z) => openReportModal(z)}
          onOpenCamera={(cam) => setActiveCamera(cam)}
          onSaveParkedCar={handleSaveParkedCar}
          onClearParkedCar={handleClearParkedCar}
          onConfirmReport={handleConfirmReport}
          refreshNonce={detailNonce}
        />
      );
    }

    return (
      <div className="flex flex-col h-full min-h-0">
        {/* Header */}
        <div className="px-4 pt-3.5 pb-2.5 border-b border-slate-100 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <BrandLogo size={34} />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h1 className="text-[16px] font-extrabold tracking-tight text-slate-900 leading-none">
                    VigoPark
                  </h1>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    Vigo
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 truncate mt-0.5">
                  {sync.status === "ok"
                    ? `Concello de Vigo · ${formatRelativeTime(sync.lastSyncedAt)}`
                    : "Pontevedra · Datos en tiempo real"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleManualSync}
                disabled={syncing}
                title="Sincronizar con datos.vigo.org"
                aria-label="Actualizar datos"
                className="p-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors disabled:opacity-50"
              >
                <RefreshCw
                  className={cn("w-4 h-4", syncing && "animate-spin")}
                />
              </button>
              <button
                type="button"
                onClick={() => setIsHowOpen(true)}
                title="¿Cómo funciona? Satélite vs. tiempo real"
                aria-label="Cómo funciona"
                className="p-2 rounded-xl text-slate-600 hover:text-blue-600 hover:bg-blue-50 transition-colors"
              >
                <HelpCircle className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Search */}
          <div className="relative mt-3">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Buscar calle, barrio o parking en Vigo…"
              aria-label="Buscar aparcamiento en Vigo"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/90 focus:bg-white pl-9 pr-8 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15 transition-all"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput("")}
                aria-label="Limpiar búsqueda"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-slate-400 hover:text-slate-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Filter chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar vp-fade-right mt-2.5 pb-0.5 pr-4">
            {FILTER_CHIPS.map((chip) => {
              const active = activeFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => {
                    setActiveFilter(chip.id);
                    setSidebarTab("zones");
                  }}
                  className={cn(
                    "inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold border transition-colors",
                    active
                      ? "bg-slate-900 border-slate-900 text-white"
                      : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  )}
                >
                  {chip.id === "live" && <Radio className="w-3 h-3" />}
                  {chip.id === "ev" && <Zap className="w-3 h-3" />}
                  {chip.id === "favorites" && <Star className="w-3 h-3" />}
                  {chip.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Compact KPI strip */}
        <div className="grid grid-cols-3 divide-x divide-slate-100 bg-slate-50/70 border-b border-slate-100 px-2 py-2 shrink-0">
          <div className="px-2 text-center">
            <div className="text-[15px] font-extrabold text-slate-900 tabular-nums leading-tight">
              {formatNumberEs(summary.totalAvailable)}
            </div>
            <div className="text-[10px] font-medium text-slate-500">
              Plazas libres
            </div>
          </div>
          <div className="px-2 text-center">
            <div className="text-[15px] font-extrabold text-emerald-700 tabular-nums leading-tight">
              {summary.liveZonesCount}
            </div>
            <div className="text-[10px] font-medium text-slate-500">
              Sensor oficial
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              setSidebarTab((t) => (t === "reports" ? "zones" : "reports"))
            }
            className="px-2 text-center hover:bg-white/70 rounded-lg transition-colors"
          >
            <div className="text-[15px] font-extrabold text-[#0B63F6] tabular-nums leading-tight">
              {reports.length}
            </div>
            <div className="text-[10px] font-medium text-slate-500">
              Avisos activos
            </div>
          </button>
        </div>

        {/* Neighborhood quick jump */}
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar vp-fade-right pl-3.5 pr-6 py-2 border-b border-slate-100 shrink-0">
          {VIGO_NEIGHBORHOODS.map((n) => {
            const active = neighborhood === n.id;
            return (
              <button
                key={n.id}
                type="button"
                onClick={() => handleSelectNeighborhood(n.id)}
                className={cn(
                  "whitespace-nowrap shrink-0 rounded-lg px-2 py-1 text-[10.5px] font-semibold transition-colors",
                  active
                    ? "bg-blue-50 text-blue-700 ring-1 ring-blue-200"
                    : "text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                )}
              >
                {n.label}
              </button>
            );
          })}
        </div>

        {/* Tabs + sort bar */}
        <div className="flex items-center justify-between gap-2 px-3.5 py-2 shrink-0">
          <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setSidebarTab("zones")}
              className={cn(
                "px-2.5 py-1 rounded-md transition-colors tabular-nums",
                sidebarTab === "zones"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-500 hover:text-slate-800"
              )}
            >
              Zonas ({zones.length})
            </button>
            <button
              type="button"
              onClick={() => setSidebarTab("reports")}
              className={cn(
                "inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition-colors tabular-nums",
                sidebarTab === "reports"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-500 hover:text-slate-800"
              )}
            >
              <MessageSquare className="w-3 h-3" />
              Avisos ({reports.length})
            </button>
          </div>

          {sidebarTab === "zones" && (
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as SortMode)}
              aria-label="Ordenar resultados"
              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 focus:border-blue-500 focus:outline-none"
            >
              <option value="smart">Relevancia</option>
              <option value="distance">Más cerca</option>
              <option value="available">Más libres</option>
              <option value="price">Más barato</option>
            </select>
          )}
        </div>

        {/* Scrollable list */}
        <div className="flex-1 overflow-y-auto vp-scroll px-3.5 pb-4 space-y-2">
          {errorMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700">
              {errorMsg}
            </div>
          )}

          {sidebarTab === "zones" ? (
            loading && zones.length === 0 ? (
              <div className="space-y-2.5">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="h-24 rounded-xl bg-slate-100 animate-pulse"
                  />
                ))}
              </div>
            ) : zones.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center">
                <MapPin className="w-6 h-6 text-slate-300 mx-auto mb-2" />
                <p className="text-xs font-bold text-slate-700">
                  Sin resultados en Vigo
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  Prueba a quitar algún filtro o busca otro barrio.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput("");
                    setActiveFilter("all");
                    setNeighborhood("all");
                    sendMapCommand({ type: "reset" });
                  }}
                  className="mt-3 rounded-lg bg-slate-900 text-white px-3 py-1.5 text-[11px] font-semibold hover:bg-slate-800"
                >
                  Ver todo Vigo
                </button>
              </div>
            ) : (
              zones.map((zone) => (
                <ZoneCard
                  key={zone.id}
                  zone={zone}
                  isSelected={zone.id === selectedZoneId}
                  xerActive={xerStatus.isActive}
                  onSelect={handleSelectZone}
                  onHover={setHoveredZoneId}
                  onToggleFavorite={handleToggleFavorite}
                />
              ))
            )
          ) : reports.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center">
              <MessageSquare className="w-6 h-6 text-slate-300 mx-auto mb-2" />
              <p className="text-xs font-bold text-slate-700">
                No hay avisos activos ahora
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                Sé el primero en avisar cuando dejes una plaza libre en Vigo.
              </p>
              <button
                type="button"
                onClick={() => openReportModal(null)}
                className="mt-3 rounded-lg bg-[#0B63F6] text-white px-3 py-1.5 text-[11px] font-semibold hover:bg-[#084EC4]"
              >
                + Publicar aviso
              </button>
            </div>
          ) : (
            reports.map((r) => {
              const meta = getReportTypeMeta(r.reportType);
              return (
                <div
                  key={r.id}
                  onClick={() => {
                    setActiveReport(r);
                    sendMapCommand({
                      type: "flyTo",
                      lat: r.lat,
                      lng: r.lng,
                      zoom: 17,
                      offsetSidebar: true,
                    });
                  }}
                  className="rounded-xl border border-slate-200 bg-white hover:border-slate-300 hover:shadow-xs p-3 cursor-pointer transition-all"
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
                      {r.spotsDelta > 1 ? ` · ${r.spotsDelta} plazas` : ""}
                    </span>
                    <span className="text-[10px] text-slate-400 tabular-nums">
                      {formatRelativeTime(r.createdAt)}
                    </span>
                  </div>
                  <div className="text-xs font-bold text-slate-900 mt-1.5 truncate">
                    {r.streetLabel || r.zoneName || "Calle de Vigo"}
                  </div>
                  {r.note && (
                    <p className="text-[11px] text-slate-600 mt-0.5 line-clamp-2">
                      “{r.note}”
                    </p>
                  )}
                  <div className="mt-2 flex items-center justify-between text-[10.5px] text-slate-500">
                    <span>
                      {r.reporterAlias} · {formatMinutesRemaining(r.expiresAt)}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleConfirmReport(r.id);
                      }}
                      className="inline-flex items-center gap-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-0.5 font-semibold tabular-nums"
                    >
                      <ThumbsUp className="w-2.5 h-2.5" />
                      {r.confirmations}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  };

  return (
    <main className="relative h-dvh w-screen overflow-hidden bg-slate-200">
      {/* Full-bleed interactive map */}
      <div className="absolute inset-0 z-0">
        <VigoMap
          zones={zones}
          reports={reports}
          cameras={cameras}
          showCameras={showCameras}
          showReports={showReports}
          layerMode={layerMode}
          selectedZoneId={selectedZoneId}
          hoveredZoneId={hoveredZoneId}
          userLocation={userLocation}
          parkedCar={parkedCar}
          isPickingLocation={isPickingLocation}
          pickedLocation={pickedLocation}
          command={mapCommand}
          onSelectZone={handleSelectZone}
          onSelectCamera={(cam) => setActiveCamera(cam)}
          onSelectReport={(r) => setActiveReport(r)}
          onPickLocation={handlePickLocation}
          onOutOfBoundsPick={() =>
            showToast("Selecciona un punto dentro del municipio de Vigo.", "warn")
          }
        />
      </div>

      {/* Desktop floating left sidebar */}
      <aside
        aria-label="Buscador de aparcamientos en Vigo"
        className="hidden lg:flex flex-col fixed top-4 left-4 bottom-4 w-[380px] z-[500] rounded-2xl bg-white/95 backdrop-blur-xl border border-slate-200/80 shadow-[0_16px_40px_-10px_rgba(15,23,42,0.22)] overflow-hidden"
      >
        {renderPanelContent()}
      </aside>

      {/* Mobile compact top bar */}
      <div className="lg:hidden fixed top-3 left-3 right-3 z-[500] flex items-center justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto flex items-center gap-2 rounded-2xl bg-white/95 backdrop-blur-xl border border-slate-200/80 shadow-lg px-3 py-2">
          <BrandLogo size={26} />
          <span className="text-sm font-extrabold tracking-tight text-slate-900">
            VigoPark
          </span>
        </div>
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowCameras((v) => !v)}
            aria-label="Mostrar cámaras de tráfico"
            className={cn(
              "inline-flex items-center justify-center w-9 h-9 rounded-xl border shadow-lg backdrop-blur-xl transition-colors",
              showCameras
                ? "bg-slate-900 border-slate-900 text-white"
                : "bg-white/95 border-slate-200 text-slate-700"
            )}
          >
            <Camera className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setIsHowOpen(true)}
            aria-label="Cómo funciona"
            className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-white/95 backdrop-blur-xl border border-slate-200 text-slate-700 shadow-lg"
          >
            <Info className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => openReportModal(selectedZone)}
            className="inline-flex items-center gap-1 rounded-xl bg-[#0B63F6] text-white px-3 h-9 text-xs font-bold shadow-lg whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Avisar
          </button>
        </div>
      </div>

      {/* Desktop floating top-right utility bar */}
      <div className="hidden lg:flex items-center gap-2 fixed top-4 right-4 z-[500]">
        <button
          type="button"
          onClick={() => setIsHowOpen(true)}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-white/92 hover:bg-white backdrop-blur-xl border border-slate-200/80 px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-[0_8px_24px_-6px_rgba(15,23,42,0.2)] transition-colors"
        >
          <Info className="w-3.5 h-3.5 text-blue-600 shrink-0" />
          Satélite + datos en vivo · ¿Cómo funciona?
        </button>

        <button
          type="button"
          onClick={() => setShowCameras((v) => !v)}
          className={cn(
            "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-2 text-xs font-semibold backdrop-blur-xl shadow-[0_8px_24px_-6px_rgba(15,23,42,0.2)] transition-colors",
            showCameras
              ? "bg-slate-900 border-slate-900 text-white"
              : "bg-white/92 hover:bg-white border-slate-200/80 text-slate-700"
          )}
        >
          <Camera className="w-3.5 h-3.5 shrink-0" />
          Cámaras
          <span
            className={cn(
              "rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums leading-none",
              showCameras
                ? "bg-white/20 text-white"
                : "bg-slate-100 text-slate-600"
            )}
          >
            {cameras.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => openReportModal(selectedZone)}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[#0B63F6] hover:bg-[#084EC4] text-white px-4 py-2 text-xs font-bold shadow-[0_8px_24px_-4px_rgba(11,99,246,0.5)] transition-colors"
        >
          <Plus className="w-4 h-4 shrink-0" />
          Avisar plaza
        </button>
      </div>

      {/* Pin-drop mode banner */}
      {isPickingLocation && (
        <div className="fixed top-16 lg:top-20 left-1/2 lg:left-[calc(50%+190px)] -translate-x-1/2 z-[700] flex items-center gap-3 rounded-full bg-slate-900 text-white px-4 py-2.5 shadow-2xl border border-white/15 max-w-[92vw]">
          <MapPin className="w-4 h-4 text-blue-400 shrink-0 animate-bounce" />
          <span className="text-xs font-semibold truncate">
            Haz clic en la calle de Vigo para colocar el aviso
          </span>
          <button
            type="button"
            onClick={() => {
              setIsPickingLocation(false);
              setIsReportOpen(true);
            }}
            className="rounded-full bg-white/15 hover:bg-white/25 px-2.5 py-1 text-[11px] font-bold shrink-0"
          >
            Cancelar
          </button>
        </div>
      )}

      {/* Parked car floating tracker (desktop top-center-right) */}
      {parkedCar && !isPickingLocation && (
        <div className="fixed top-16 lg:top-[64px] right-3 lg:right-4 z-[490] flex items-center gap-2.5 rounded-2xl bg-indigo-600 text-white px-3.5 py-2 shadow-xl border border-indigo-400/40 max-w-[300px]">
          <Car className="w-4 h-4 shrink-0" />
          <button
            type="button"
            onClick={() =>
              sendMapCommand({
                type: "flyTo",
                lat: parkedCar.lat,
                lng: parkedCar.lng,
                zoom: 17,
                offsetSidebar: true,
              })
            }
            className="text-left min-w-0"
          >
            <div className="text-[11px] font-bold truncate leading-tight">
              Tu coche · {parkedCar.label}
            </div>
            <div className="text-[10px] text-indigo-100 truncate tabular-nums">
              {parkedElapsedText}
              {parkedCar.note ? ` · ${parkedCar.note}` : ""}
            </div>
          </button>
          <button
            type="button"
            onClick={handleClearParkedCar}
            aria-label="Retirar coche guardado"
            className="p-1 rounded-full hover:bg-white/15 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Selected community report floating card */}
      {activeReport && !isPickingLocation && (
        <div className="fixed bottom-24 lg:bottom-16 left-1/2 lg:left-[calc(50%+190px)] -translate-x-1/2 z-[600] w-[320px] max-w-[92vw] rounded-2xl bg-white/96 backdrop-blur-xl border border-slate-200 shadow-2xl p-3.5">
          {(() => {
            const meta = getReportTypeMeta(activeReport.reportType);
            return (
              <>
                <div className="flex items-start justify-between gap-2">
                  <span
                    className={cn(
                      "inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold",
                      meta.bgClass,
                      meta.textClass,
                      meta.borderClass
                    )}
                  >
                    {meta.label}
                    {activeReport.spotsDelta > 1
                      ? ` (${activeReport.spotsDelta})`
                      : ""}
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveReport(null)}
                    aria-label="Cerrar aviso"
                    className="p-0.5 rounded-full text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="text-xs font-bold text-slate-900 mt-1.5">
                  {activeReport.streetLabel ||
                    activeReport.zoneName ||
                    "Aviso en Vigo"}
                </div>
                {activeReport.note && (
                  <p className="text-[11.5px] text-slate-600 mt-1 leading-snug">
                    “{activeReport.note}”
                  </p>
                )}
                <div className="mt-2.5 flex items-center justify-between gap-2 text-[10.5px] text-slate-500">
                  <span>
                    {activeReport.reporterAlias} ·{" "}
                    {formatRelativeTime(activeReport.createdAt)}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleConfirmReport(activeReport.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 px-2 py-1 font-semibold tabular-nums"
                    >
                      <ThumbsUp className="w-3 h-3" />
                      {activeReport.confirmations}
                    </button>
                    {activeReport.zoneId && (
                      <button
                        type="button"
                        onClick={() => {
                          const z = allZones.find(
                            (item) => item.id === activeReport.zoneId
                          );
                          if (z) handleSelectZone(z);
                          setActiveReport(null);
                        }}
                        className="rounded-lg bg-[#0B63F6] text-white px-2.5 py-1 font-semibold hover:bg-[#084EC4]"
                      >
                        Ver zona
                      </button>
                    )}
                  </div>
                </div>
              </>
            );
          })()}
        </div>
      )}

      {/* Floating bottom-right map controls + layer switcher */}
      <div className="fixed right-3 lg:right-4 bottom-24 lg:bottom-7 z-[500] flex flex-col items-end gap-2.5">
        <div className="flex flex-col rounded-xl bg-white/94 backdrop-blur-xl border border-slate-200/80 shadow-lg overflow-hidden divide-y divide-slate-100">
          <button
            type="button"
            onClick={handleLocateMe}
            disabled={locating}
            title="Mi ubicación en Vigo"
            aria-label="Mi ubicación"
            className={cn(
              "w-9 h-9 flex items-center justify-center transition-colors",
              userLocation
                ? "text-blue-600 bg-blue-50/70 hover:bg-blue-100/70"
                : "text-slate-700 hover:bg-slate-100"
            )}
          >
            <Crosshair className={cn("w-4 h-4", locating && "animate-pulse")} />
          </button>
          <button
            type="button"
            onClick={() => sendMapCommand({ type: "reset" })}
            title="Centrar en Vigo"
            aria-label="Centrar en Vigo"
            className="w-9 h-9 flex items-center justify-center text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => sendMapCommand({ type: "zoomIn" })}
            title="Acercar"
            aria-label="Acercar mapa"
            className="w-9 h-9 flex items-center justify-center text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => sendMapCommand({ type: "zoomOut" })}
            title="Alejar"
            aria-label="Alejar mapa"
            className="w-9 h-9 flex items-center justify-center text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <Minus className="w-4 h-4" />
          </button>
        </div>

        {/* Layer switcher with satellite thumbnail */}
        <div className="flex items-center gap-1 rounded-xl bg-white/94 backdrop-blur-xl border border-slate-200/80 p-1 shadow-lg">
          <button
            type="button"
            onClick={() => setLayerMode("hybrid")}
            className={cn(
              "relative flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-bold transition-all",
              layerMode === "hybrid"
                ? "bg-slate-900 text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-100"
            )}
          >
            <img
              src="/images/vigo-ria-aerial.jpg"
              alt=""
              className="w-4 h-4 rounded object-cover ring-1 ring-white/40"
            />
            <span className="hidden sm:inline">Híbrido</span>
          </button>
          <button
            type="button"
            onClick={() => setLayerMode("satellite")}
            className={cn(
              "inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-bold transition-all",
              layerMode === "satellite"
                ? "bg-slate-900 text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-100"
            )}
          >
            <Layers className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Satélite</span>
          </button>
          <button
            type="button"
            onClick={() => setLayerMode("street")}
            className={cn(
              "inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-bold transition-all",
              layerMode === "street"
                ? "bg-slate-900 text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-100"
            )}
          >
            <MapIcon className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Mapa</span>
          </button>
        </div>
      </div>

      {/* Desktop bottom-center compact legend + XER status */}
      <div className="hidden lg:flex items-center gap-3 fixed bottom-5 left-[412px] z-[450] rounded-full bg-white/92 backdrop-blur-xl border border-slate-200/80 px-3.5 py-1.5 text-[11px] font-semibold text-slate-700 shadow-lg">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-emerald-500" />
          Libre
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-amber-500" />
          Pocas
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-rose-500" />
          Lleno
        </span>
        <button
          type="button"
          onClick={() => setShowReports((v) => !v)}
          className={cn(
            "inline-flex items-center gap-1.5 transition-opacity",
            showReports ? "opacity-100" : "opacity-45 line-through"
          )}
          title="Mostrar u ocultar avisos de conductores"
        >
          <span className="w-2 h-2 rounded-full bg-teal-500 ring-2 ring-teal-300/60" />
          Avisos
        </button>
        <span className="h-3.5 w-px bg-slate-200" />
        <span
          className={cn(
            "inline-flex items-center gap-1",
            xerStatus.isActive ? "text-sky-700" : "text-emerald-700"
          )}
          title={xerStatus.detail}
        >
          <span
            className={cn(
              "w-2 h-2 rounded-full",
              xerStatus.isActive ? "bg-sky-500" : "bg-emerald-500"
            )}
          />
          {xerStatus.label}
        </span>
      </div>

      {/* Mobile bottom sheet */}
      <div
        className={cn(
          "lg:hidden fixed left-0 right-0 bottom-0 z-[550] flex flex-col rounded-t-2xl bg-white/97 backdrop-blur-xl border-t border-slate-200 shadow-[0_-12px_36px_rgba(15,23,42,0.2)] transition-all duration-300",
          mobileSheet === "open" ? "h-[78dvh]" : "h-[74px]"
        )}
      >
        <button
          type="button"
          onClick={() =>
            setMobileSheet((s) => (s === "open" ? "peek" : "open"))
          }
          className="flex flex-col items-center pt-2 pb-2.5 px-4 shrink-0 border-b border-slate-100"
        >
          <span className="w-10 h-1 rounded-full bg-slate-300 mb-2" />
          <div className="w-full flex items-center justify-between text-xs font-bold text-slate-800">
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <List className="w-3.5 h-3.5 text-blue-600" />
              {selectedZone
                ? selectedZone.name
                : `${formatNumberEs(summary.totalAvailable)} plazas libres · ${zones.length} zonas`}
            </span>
            <span className="inline-flex items-center gap-0.5 text-blue-600 text-[11px]">
              {mobileSheet === "open" ? (
                <>
                  Mapa <ChevronDown className="w-3.5 h-3.5" />
                </>
              ) : (
                <>
                  Ver lista <ChevronUp className="w-3.5 h-3.5" />
                </>
              )}
            </span>
          </div>
        </button>
        {mobileSheet === "open" && (
          <div className="flex-1 min-h-0 overflow-hidden">
            {renderPanelContent()}
          </div>
        )}
      </div>

      {/* Toast notification */}
      {toast && (
        <div
          role="status"
          className={cn(
            "fixed bottom-24 lg:bottom-16 left-1/2 lg:left-[calc(50%+190px)] -translate-x-1/2 z-[1400] rounded-full px-4 py-2 text-xs font-semibold text-white shadow-xl transition-all whitespace-nowrap",
            toast.tone === "ok"
              ? "bg-slate-900"
              : toast.tone === "warn"
                ? "bg-rose-600"
                : "bg-blue-700"
          )}
        >
          {toast.text}
        </div>
      )}

      {/* Modals */}
      <ReportModal
        isOpen={isReportOpen}
        zones={allZones.length > 0 ? allZones : zones}
        initialZoneId={reportInitialZoneId}
        pickedLocation={pickedLocation}
        userLocation={userLocation}
        onClose={() => {
          setIsReportOpen(false);
          setPickedLocation(null);
        }}
        onStartPickOnMap={handleStartPickOnMap}
        onSubmitted={({ reportType, zoneName }) => {
          setPickedLocation(null);
          void fetchZones({ silent: true });
          void fetchReports();
          setDetailNonce((n) => n + 1);
          const meta = getReportTypeMeta(reportType);
          showToast(
            `${meta.label} publicado${zoneName ? ` en ${zoneName}` : ""}`,
            "ok"
          );
        }}
      />

      <CameraModal
        camera={activeCamera}
        onClose={() => setActiveCamera(null)}
      />

      <HowItWorksModal
        isOpen={isHowOpen}
        sync={sync}
        liveZonesCount={summary.liveZonesCount}
        camerasCount={cameras.length}
        onClose={() => setIsHowOpen(false)}
      />
    </main>
  );
}
