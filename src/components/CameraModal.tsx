"use client";

import { useEffect, useState } from "react";
import { Camera, MapPin, RefreshCw, X } from "lucide-react";
import type { TrafficCameraDTO } from "@/lib/types";
import { cn } from "@/lib/utils";

interface CameraModalProps {
  camera: TrafficCameraDTO | null;
  onClose: () => void;
}

export function CameraModal({ camera, onClose }: CameraModalProps) {
  if (!camera) return null;
  return <CameraModalInner key={camera.id} camera={camera} onClose={onClose} />;
}

function CameraModalInner({
  camera,
  onClose,
}: {
  camera: TrafficCameraDTO;
  onClose: () => void;
}) {
  const [tick, setTick] = useState(() => Date.now());
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!autoRefresh) return;
    const id = window.setInterval(() => {
      setTick(Date.now());
      setError(false);
    }, 15000);
    return () => window.clearInterval(id);
  }, [autoRefresh]);

  return (
    <div
      className="fixed inset-0 z-[1250] flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Cámara de tráfico ${camera.name}`}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden"
      >
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-100">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 border border-rose-200 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                EN DIRECTO
              </span>
              <h3 className="text-sm font-extrabold text-slate-900 truncate">
                {camera.name}
              </h3>
            </div>
            <p className="flex items-center gap-1 text-[11px] text-slate-500 mt-0.5 tabular-nums">
              <MapPin className="w-3 h-3" />
              Cámara #{camera.id} · {camera.lat.toFixed(4)},{" "}
              {camera.lng.toFixed(4)} · Concello de Vigo
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar cámara"
            className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="relative aspect-video w-full bg-slate-950 flex items-center justify-center overflow-hidden">
          {loading && !error && (
            <div className="absolute inset-0 bg-slate-900 animate-pulse flex items-center justify-center text-xs text-slate-400">
              Cargando imagen de la cámara municipal…
            </div>
          )}
          {!error ? (
            <img
              key={`${camera.id}-${tick}`}
              src={`${camera.imageUrl}?t=${tick}`}
              alt={`Vista en directo de ${camera.name}`}
              onLoad={() => setLoading(false)}
              onError={() => {
                setLoading(false);
                setError(true);
              }}
              className={cn(
                "w-full h-full object-cover transition-opacity duration-300",
                loading ? "opacity-0" : "opacity-100"
              )}
            />
          ) : (
            <div className="text-center text-slate-300 px-6">
              <Camera className="w-8 h-8 mx-auto mb-2 opacity-60" />
              <p className="text-sm font-semibold">
                Cámara temporalmente no disponible
              </p>
              <p className="text-xs text-slate-400 mt-1">
                El servidor del Concello de Vigo no respondió para esta cámara.
                Prueba a recargar en unos segundos.
              </p>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-slate-50 border-t border-slate-100 text-xs">
          <span className="text-slate-500 text-[11px]">
            Captura pública actualizada periódicamente (alternativa real al
            satélite en directo).
          </span>
          <div className="flex items-center gap-2">
            <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={autoRefresh}
                onChange={(e) => setAutoRefresh(e.target.checked)}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              Auto (15 s)
            </label>
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                setError(false);
                setTick(Date.now());
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white px-3 py-1.5 text-[11px] font-semibold transition-colors"
            >
              <RefreshCw className="w-3 h-3" />
              Actualizar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
