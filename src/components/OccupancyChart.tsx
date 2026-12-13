"use client";

import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

interface OccupancyChartProps {
  hourlyProfile: number[];
  currentHour: number;
}

export function OccupancyChart({
  hourlyProfile,
  currentHour,
}: OccupancyChartProps) {
  const data = hourlyProfile.map((occ, hour) => ({
    hour,
    label: `${String(hour).padStart(2, "0")}h`,
    occupancy: Math.max(0, Math.min(100, Math.round(occ))),
    isCurrent: hour === currentHour,
  }));

  const getBarColor = (occ: number, isCurrent: boolean) => {
    if (isCurrent) return "#0B63F6";
    if (occ >= 85) return "#FDA4AF";
    if (occ >= 65) return "#FCD34D";
    return "#CBD5E1";
  };

  return (
    <div className="w-full h-[132px]">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          margin={{ top: 8, right: 2, left: -28, bottom: 0 }}
          barCategoryGap={2}
        >
          <XAxis
            dataKey="hour"
            tickLine={false}
            axisLine={{ stroke: "#E2E8F0" }}
            interval={3}
            tickFormatter={(h: number) => `${String(h).padStart(2, "0")}h`}
            tick={{ fontSize: 10, fill: "#64748B", fontWeight: 500 }}
          />
          <YAxis
            domain={[0, 100]}
            ticks={[0, 50, 100]}
            tickLine={false}
            axisLine={false}
            tickFormatter={(v: number) => `${v}%`}
            tick={{ fontSize: 9, fill: "#94A3B8" }}
          />
          <Tooltip
            cursor={{ fill: "rgba(11, 99, 246, 0.06)" }}
            content={({ active, payload }) => {
              if (!active || !payload || payload.length === 0) return null;
              const item = payload[0].payload as {
                hour: number;
                occupancy: number;
                isCurrent: boolean;
              };
              const nextHour = (item.hour + 1) % 24;
              const status =
                item.occupancy >= 85
                  ? "Muy concurrido"
                  : item.occupancy >= 65
                    ? "Ocupación media-alta"
                    : "Fácil aparcar";
              return (
                <div className="rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] text-white shadow-lg">
                  <div className="font-semibold tabular-nums">
                    {String(item.hour).padStart(2, "0")}:00 –{" "}
                    {String(nextHour).padStart(2, "0")}:00
                    {item.isCurrent ? " · Ahora" : ""}
                  </div>
                  <div className="text-slate-300 tabular-nums">
                    {item.occupancy}% ocupado · {status}
                  </div>
                </div>
              );
            }}
          />
          <Bar dataKey="occupancy" radius={[3, 3, 0, 0]} maxBarSize={14}>
            {data.map((entry) => (
              <Cell
                key={entry.hour}
                fill={getBarColor(entry.occupancy, entry.isCurrent)}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
