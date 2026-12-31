"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeftRight,
  BarChart3,
  CalendarClock,
  LayoutDashboard,
  LogOut,
  PiggyBank,
  Plug,
  Settings,
  Wallet,
  Wrench,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { signOutAction } from "@/actions/auth";

const NAV_ITEMS = [
  { href: "/", label: "Inicio", icon: LayoutDashboard },
  { href: "/movimientos", label: "Movimientos", icon: ArrowLeftRight },
  { href: "/cuentas", label: "Cuentas", icon: Wallet },
  { href: "/fondos", label: "Fondos", icon: PiggyBank },
  { href: "/planificacion", label: "Planificación", icon: CalendarClock },
  { href: "/taller", label: "Taller", icon: Wrench },
  { href: "/reportes", label: "Reportes", icon: BarChart3 },
  { href: "/integraciones", label: "Integraciones", icon: Plug },
  { href: "/ajustes", label: "Ajustes", icon: Settings },
];

const MOBILE_PRIMARY = NAV_ITEMS.slice(0, 5);

export function AppShell({
  userEmail,
  children,
}: {
  userEmail?: string | null;
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      {/* Desktop Left Navigation Rail */}
      <aside className="hidden md:flex md:flex-col md:w-56 md:shrink-0 border-r border-[var(--border-hairline)] bg-[var(--bg-surface)] md:sticky md:top-0 md:h-screen">
        <div className="px-5 py-5 border-b border-[var(--border-hairline)] flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-md bg-[var(--ink-primary)] flex items-center justify-center">
            <span className="text-white text-sm font-semibold tracking-tight">G</span>
          </div>
          <div>
            <p className="text-sm font-semibold tracking-tight leading-none">Guita</p>
            <p className="text-[11px] text-[var(--ink-muted)] mt-0.5 leading-none">
              Finanzas personales
            </p>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = isActive(href);
            return (
              <Link
                key={href}
                href={href}
                className={cn(
                  "flex items-center gap-2.5 px-2.5 py-2 rounded-md text-sm transition-colors",
                  active
                    ? "bg-[var(--bg-subtle)] text-[var(--ink-primary)] font-medium"
                    : "text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]/70 hover:text-[var(--ink-primary)]"
                )}
              >
                <Icon className="w-4 h-4 shrink-0" strokeWidth={active ? 2 : 1.7} />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[var(--border-hairline)]">
          {userEmail && (
            <p className="px-2.5 pb-2 text-[11px] text-[var(--ink-muted)] truncate">
              {userEmail}
            </p>
          )}
          <form action={signOutAction}>
            <button
              type="submit"
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md text-sm text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)] cursor-pointer transition-colors"
            >
              <LogOut className="w-4 h-4" strokeWidth={1.7} />
              <span>Cerrar sesión</span>
            </button>
          </form>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="md:hidden sticky top-0 z-30 flex items-center justify-between px-4 py-3 bg-[var(--bg-surface)] border-b border-[var(--border-hairline)]">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded bg-[var(--ink-primary)] flex items-center justify-center">
            <span className="text-white text-xs font-semibold">G</span>
          </div>
          <span className="text-sm font-semibold tracking-tight">Guita</span>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/taller" className="text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]">
            Taller
          </Link>
          <Link href="/ajustes" className="text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]">
            Ajustes
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 min-w-0 pb-20 md:pb-8">
        <div className="max-w-6xl mx-auto px-4 md:px-8 py-6 md:py-8">{children}</div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-[var(--bg-surface)] border-t border-[var(--border-hairline)] grid grid-cols-5 px-1 py-1.5">
        {MOBILE_PRIMARY.map(({ href, label, icon: Icon }) => {
          const active = isActive(href);
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 py-1 rounded text-[10px]",
                active
                  ? "text-[var(--ink-primary)] font-medium"
                  : "text-[var(--ink-muted)]"
              )}
            >
              <Icon className="w-4 h-4" strokeWidth={active ? 2 : 1.7} />
              <span className="truncate max-w-full px-1">{label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
