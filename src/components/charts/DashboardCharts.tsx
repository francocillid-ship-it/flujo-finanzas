"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatMoney, formatMoneyCompact } from "@/lib/money";

export interface MonthlyCashflowPoint {
  label: string;
  ingresos: number;
  gastos: number;
}

export interface BalanceEvolutionPoint {
  label: string;
  saldo: number;
}

export interface CategorySlice {
  name: string;
  value: number;
  color: string;
}

export function IncomeVsExpenseChart({ data }: { data: MonthlyCashflowPoint[] }) {
  if (data.length === 0) {
    return (
      <div className="h-56 flex items-center justify-center text-xs text-[var(--ink-muted)]">
        Registrá movimientos para ver el flujo mensual.
      </div>
    );
  }

  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, left: -12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="2 2" stroke="#e4e4df" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 11, fill: "#84847e" }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            tickFormatter={(v) => formatMoneyCompact(v, "ARS")}
            tick={{ fontSize: 11, fill: "#84847e" }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            formatter={(value: number, name: string) => [
              formatMoney(value, "ARS", { decimals: 0 }),
              name === "ingresos" ? "Ingresos" : "Gastos",
            ]}
            contentStyle={{
              backgroundColor: "#ffffff",
              border: "1px solid #e4e4df",
              borderRadius: "6px",
              fontSize: "12px",
            }}
          />
          <Bar dataKey="ingresos" fill="#15803d" radius={[2, 2, 0, 0]} maxBarSize={28} />
          <Bar dataKey="gastos" fill="#b91c1c" radius={[2, 2, 0, 0]} maxBarSize={28} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function BalanceEvolutionChart({ data }: { data: BalanceEvolutionPoint[] }) {
  if (data.length === 0) {
    return (
      <div className="h-56 flex items-center justify-center text-xs text-[var(--ink-muted)]">
        Sin datos suficientes para graficar la evolución del saldo.
      </div>
    );
  }

  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 4, left: -12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="2 2" stroke="#e4e4df" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 11, fill: "#84847e" }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            tickFormatter={(v) => formatMoneyCompact(v, "ARS")}
            tick={{ fontSize: 11, fill: "#84847e" }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            formatter={(value: number) => [formatMoney(value, "ARS", { decimals: 0 }), "Saldo líquido"]}
            contentStyle={{
              backgroundColor: "#ffffff",
              border: "1px solid #e4e4df",
              borderRadius: "6px",
              fontSize: "12px",
            }}
          />
          <Line
            type="monotone"
            dataKey="saldo"
            stroke="#141413"
            strokeWidth={2}
            dot={{ r: 2.5, fill: "#141413" }}
            activeDot={{ r: 4 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function CategoryBreakdownChart({ data }: { data: CategorySlice[] }) {
  if (data.length === 0) {
    return (
      <div className="h-52 flex items-center justify-center text-xs text-[var(--ink-muted)]">
        Sin gastos registrados este mes.
      </div>
    );
  }

  return (
    <div className="flex flex-col sm:flex-row items-center gap-4">
      <div className="h-44 w-44 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={48}
              outerRadius={72}
              strokeWidth={1}
              stroke="#ffffff"
            >
              {data.map((slice, idx) => (
                <Cell key={`${slice.name}-${idx}`} fill={slice.color} />
              ))}
            </Pie>
            <Tooltip
              formatter={(value: number) => [formatMoney(value, "ARS", { decimals: 0 }), "Gasto"]}
              contentStyle={{
                backgroundColor: "#ffffff",
                border: "1px solid #e4e4df",
                borderRadius: "6px",
                fontSize: "12px",
              }}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <div className="flex-1 w-full space-y-2">
        {data.slice(0, 6).map((item) => (
          <div key={item.name} className="flex items-center justify-between text-xs gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="w-2.5 h-2.5 rounded-sm shrink-0"
                style={{ backgroundColor: item.color }}
              />
              <span className="text-[var(--ink-secondary)] truncate">{item.name}</span>
            </div>
            <span className="tabular-nums font-medium text-[var(--ink-primary)] whitespace-nowrap">
              {formatMoney(item.value, "ARS", { decimals: 0 })}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
