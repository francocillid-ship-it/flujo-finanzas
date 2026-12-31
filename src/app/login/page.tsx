"use client";

import { useActionState } from "react";
import Link from "next/link";
import { signInAction, type ActionState } from "@/actions/auth";

const initialState: ActionState = {};

export default function LoginPage() {
  const [state, action, pending] = useActionState(signInAction, initialState);

  return (
    <div className="min-h-screen flex items-center justify-center px-4 bg-[var(--bg-canvas)]">
      <div className="w-full max-w-sm surface rounded-md p-7">
        <div className="flex items-center gap-2.5 mb-6">
          <div className="w-8 h-8 rounded bg-[var(--ink-primary)] flex items-center justify-center">
            <span className="text-white text-base font-semibold">G</span>
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight leading-none">Guita</h1>
            <p className="text-xs text-[var(--ink-muted)] mt-0.5">
              Finanzas personales para ingresos variables
            </p>
          </div>
        </div>

        <form action={action} className="space-y-4">
          <div>
            <label htmlFor="email" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
              Correo electrónico
            </label>
            <input
              id="email"
              name="email"
              type="email"
              required
              autoComplete="email"
              className="input-field"
              placeholder="tu@email.com"
            />
          </div>

          <div>
            <label htmlFor="password" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
              Contraseña
            </label>
            <input
              id="password"
              name="password"
              type="password"
              required
              autoComplete="current-password"
              className="input-field"
              placeholder="••••••••"
            />
          </div>

          {state.error && (
            <p className="text-xs text-[var(--accent-negative)] bg-[var(--accent-negative-bg)] border border-red-200 rounded px-3 py-2">
              {state.error}
            </p>
          )}

          <button type="submit" disabled={pending} className="btn-primary w-full">
            {pending ? "Ingresando..." : "Ingresar"}
          </button>
        </form>

        <p className="text-xs text-[var(--ink-secondary)] mt-5 text-center">
          ¿Todavía no tenés cuenta?{" "}
          <Link href="/signup" className="text-[var(--ink-primary)] font-medium underline underline-offset-2">
            Crear cuenta
          </Link>
        </p>
      </div>
    </div>
  );
}
