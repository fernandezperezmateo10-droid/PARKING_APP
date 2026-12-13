"use client";

import {
  Camera,
  CheckCircle2,
  Clock,
  Radio,
  Satellite,
  Users,
  X,
} from "lucide-react";
import type { SyncStatusDTO } from "@/lib/types";
import { formatRelativeTime } from "@/lib/utils";

interface HowItWorksModalProps {
  isOpen: boolean;
  sync: SyncStatusDTO;
  liveZonesCount: number;
  camerasCount: number;
  onClose: () => void;
}

export function HowItWorksModal({
  isOpen,
  sync,
  liveZonesCount,
  camerasCount,
  onClose,
}: HowItWorksModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[1250] flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="how-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden max-h-[92dvh] flex flex-col"
      >
        <div className="relative h-32 w-full overflow-hidden bg-slate-900 shrink-0">
          <img
            src="/images/vigo-ria-aerial.jpg"
            alt="Vista aérea de Vigo y la Ría"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-transparent" />
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="absolute top-3 right-3 p-1.5 rounded-full bg-white/90 text-slate-800 hover:bg-white shadow"
          >
            <X className="w-4 h-4" />
          </button>
          <div className="absolute bottom-3.5 left-5 right-5 text-white">
            <span className="inline-flex items-center gap-1 rounded-full bg-blue-500/90 px-2.5 py-0.5 text-[10.5px] font-bold mb-1.5">
              <Satellite className="w-3 h-3" />
              Transparencia de datos
            </span>
            <h2
              id="how-modal-title"
              className="text-lg font-extrabold leading-tight"
            >
              ¿Se pueden ver los coches por satélite en tiempo real?
            </h2>
          </div>
        </div>

        <div className="px-5 py-4 space-y-3 overflow-y-auto vp-scroll text-xs text-slate-600 leading-relaxed flex-1 min-h-0">
          <p className="text-[13px] text-slate-700">
            <strong className="text-slate-900">No directamente.</strong> Ningún
            satélite público ni comercial emite vídeo continuo de las calles:
            las imágenes satélite son <em>ortofotos estáticas</em> que se
            renuevan cada varios meses, y además dependen de la órbita, la
            privacidad y las nubes (algo muy habitual en Galicia).
          </p>

          <p className="font-semibold text-slate-900">
            Por eso VigoPark combina 4 fuentes reales centradas exclusivamente
            en Vigo:
          </p>

          <div className="space-y-2.5">
            <div className="flex items-start gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50/60 p-3">
              <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
                <Radio className="w-4 h-4" />
              </div>
              <div>
                <div className="font-bold text-slate-900">
                  1. Sensores oficiales en vivo ({liveZonesCount} parkings)
                </div>
                <p className="text-[11.5px] text-slate-600 mt-0.5">
                  Conectamos con el portal Open Data del{" "}
                  <strong>Concello de Vigo</strong> (datos.vigo.org), que
                  publica cada ~3 minutos las plazas libres reales de los
                  principales parkings subterráneos.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
                <Camera className="w-4 h-4" />
              </div>
              <div>
                <div className="font-bold text-slate-900">
                  2. Cámaras municipales de tráfico ({camerasCount} cámaras)
                </div>
                <p className="text-[11.5px] text-slate-600 mt-0.5">
                  Activa la capa <strong>Cámaras</strong> o abre cualquier
                  parking para ver la captura real más cercana de las calles de
                  Vigo (Policarpo Sanz, Urzáiz, Samil, Praza de América,
                  Balaídos…).
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-blue-200/80 bg-blue-50/50 p-3">
              <div className="w-8 h-8 rounded-lg bg-[#0B63F6] text-white flex items-center justify-center shrink-0">
                <Users className="w-4 h-4" />
              </div>
              <div>
                <div className="font-bold text-slate-900">
                  3. Avisos colaborativos en directo
                </div>
                <p className="text-[11.5px] text-slate-600 mt-0.5">
                  Como en Waze, los conductores avisan cuando dejan una plaza
                  libre, ven un hueco o encuentran una calle llena. Cada aviso
                  caduca automáticamente a los 20 minutos.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-3">
              <div className="w-8 h-8 rounded-lg bg-sky-600 text-white flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4" />
              </div>
              <div>
                <div className="font-bold text-slate-900">
                  4. Ortofoto satélite + modelo horario XER
                </div>
                <p className="text-[11.5px] text-slate-600 mt-0.5">
                  Sobre la vista satélite HD (Esri) calculamos la ocupación
                  estimada de calles XER (Zona Azul) y aparcamientos gratuitos
                  según la hora, el día y el horario oficial de Vigo (L–V 9–14 y
                  16–20 h).
                </p>
              </div>
            </div>
          </div>

        </div>

        {/* Sticky footer */}
        <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50/80 space-y-2.5 shrink-0">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 truncate">
              <CheckCircle2
                className={
                  sync.status === "ok"
                    ? "w-3.5 h-3.5 text-emerald-600 shrink-0"
                    : "w-3.5 h-3.5 text-amber-600 shrink-0"
                }
              />
              <span className="truncate">
                {sync.message ?? "Listo para sincronizar"}
              </span>
            </span>
            <span className="text-slate-500 tabular-nums shrink-0">
              {formatRelativeTime(sync.lastSyncedAt)}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs py-2.5 transition-colors"
          >
            Entendido, explorar Vigo
          </button>
        </div>
      </div>
    </div>
  );
}
