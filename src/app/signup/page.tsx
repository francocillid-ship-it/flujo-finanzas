"use client";

import { useActionState } from "react";
import Link from "next/link";
import { signUpAction, type ActionState } from "@/actions/auth";

const initialState: ActionState = {};

export default function SignUpPage() {
  const [state, action, pending] = useActionState(signUpAction, initialState);

  return (
    <div className="min-h-screen flex items-center justify-center px-4 bg-[var(--bg-canvas)]">
      <div className="w-full max-w-sm surface rounded-md p-7">
        <div className="flex items-center gap-2.5 mb-6">
          <div className="w-8 h-8 rounded bg-[var(--ink-primary)] flex items-center justify-center">
            <span className="text-white text-base font-semibold">G</span>
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight leading-none">Crear cuenta</h1>
            <p className="text-xs text-[var(--ink-muted)] mt-0.5">
              Empezá a ordenar tu caja y reservas
            </p>
          </div>
        </div>

        <form action={action} className="space-y-4">
          <div>
            <label htmlFor="displayName" className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
              Tu nombre
            </label>
            <input
              id="displayName"
              name="displayName"
              type="text"
              className="input-field"
              placeholder="Ej: Franco"
            />
          </div>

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
              minLength={6}
              autoComplete="new-password"
              className="input-field"
              placeholder="Mínimo 6 caracteres"
            />
          </div>

          {state.error && (
            <p className="text-xs text-[var(--accent-negative)] bg-[var(--accent-negative-bg)] border border-red-200 rounded px-3 py-2">
              {state.error}
            </p>
          )}
          {state.success && (
            <p className="text-xs text-[var(--accent-positive)] bg-[var(--accent-positive-bg)] border border-emerald-200 rounded px-3 py-2">
              {state.success}
            </p>
          )}

          <button type="submit" disabled={pending} className="btn-primary w-full">
            {pending ? "Creando cuenta..." : "Crear cuenta"}
          </button>
        </form>

        <p className="text-xs text-[var(--ink-secondary)] mt-5 text-center">
          ¿Ya tenés cuenta?{" "}
          <Link href="/login" className="text-[var(--ink-primary)] font-medium underline underline-offset-2">
            Ingresar
          </Link>
        </p>
      </div>
    </div>
  );
}
