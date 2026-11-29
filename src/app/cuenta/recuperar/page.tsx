"use client";

import React, { useSyncExternalStore, useState } from "react";

const AVISO_EMAIL =
  "Si el email está registrado, te enviamos un link para recuperar tu contraseña.";

const input =
  "w-full rounded-lg border border-border px-3 py-2 text-ink focus:outline-none focus:ring-2 focus:ring-brand";

function suscribirAlUrl(callback: () => void) {
  window.addEventListener("popstate", callback);
  return () => window.removeEventListener("popstate", callback);
}

function leerToken(): string | null {
  return new URLSearchParams(window.location.search).get("token");
}

function leerTokenEnServidor(): string | null {
  return null;
}

export default function RecuperarPasswordPage() {
  const token = useSyncExternalStore(suscribirAlUrl, leerToken, leerTokenEnServidor);

  const [email, setEmail] = useState("");
  const [nueva, setNueva] = useState("");
  const [repetir, setRepetir] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSolicitar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setOk(null);
    setLoading(true);
    try {
      await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      // Anti-enumeración: misma respuesta exista o no el email.
      setOk(AVISO_EMAIL);
    } catch {
      setError("No se pudo conectar con el servidor");
    } finally {
      setLoading(false);
    }
  }

  async function handleReset(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setOk(null);

    if (!nueva || !repetir) {
      setError("Completá todos los campos");
      return;
    }
    if (nueva.length < 8) {
      setError("La contraseña nueva debe tener al menos 8 caracteres");
      return;
    }
    if (nueva !== repetir) {
      setError("Las contraseñas nuevas no coinciden");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, nueva }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message ?? "No se pudo cambiar la contraseña");
        setLoading(false);
        return;
      }
      setOk("Contraseña actualizada. Ya podés ingresar.");
      setLoading(false);
    } catch {
      setError("No se pudo conectar con el servidor");
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-surface-hover px-4">
      <div className="w-full max-w-sm rounded-xl bg-surface p-8 shadow-[0px_1px_3px_rgba(0,0,0,0.1)]">
        <div className="mb-6 text-center">
          <span className="text-2xl font-bold text-ink">ARNOLD</span>
          <span className="text-2xl font-bold text-brand">GYM</span>
        </div>

        {token === null ? (
          <form onSubmit={handleSolicitar}>
            <h1 className="mb-2 text-xl font-bold text-ink">Recuperar contraseña</h1>
            <p className="mb-6 text-sm text-ink-soft">
              Ingresá tu email y te enviamos un link para elegir una contraseña nueva.
            </p>

            <label htmlFor="email" className="mb-1 block text-sm font-medium text-ink-soft">Email</label>
            <input id="email" type="email" required autoComplete="email" value={email}
              onChange={(e) => setEmail(e.target.value)} className={`${input} mb-4`} />

            {error && <p role="alert" className="mb-4 text-sm text-danger">{error}</p>}
            {ok && <p role="status" className="mb-4 text-sm text-ink">{ok}</p>}

            <button type="submit" disabled={loading}
              className="w-full rounded-lg bg-brand-strong py-2 font-bold text-surface hover:bg-brand-deep disabled:opacity-60">
              {loading ? "Enviando…" : "Enviar link"}
            </button>

            <a href="/login" className="mt-4 block text-center text-sm font-medium text-ink-soft hover:text-ink">
              Volver al login
            </a>
          </form>
        ) : (
          <form onSubmit={handleReset}>
            <h1 className="mb-2 text-xl font-bold text-ink">Nueva contraseña</h1>
            <p className="mb-6 text-sm text-ink-soft">
              Elegí una contraseña de al menos 8 caracteres.
            </p>

            <label htmlFor="nueva" className="mb-1 block text-sm font-medium text-ink-soft">Nueva contraseña</label>
            <input id="nueva" type="password" required autoComplete="new-password" value={nueva}
              onChange={(e) => setNueva(e.target.value)} className={`${input} mb-4`} />

            <label htmlFor="repetir" className="mb-1 block text-sm font-medium text-ink-soft">Repetir contraseña</label>
            <input id="repetir" type="password" required autoComplete="new-password" value={repetir}
              onChange={(e) => setRepetir(e.target.value)} className={`${input} mb-4`} />

            {error && <p role="alert" className="mb-4 text-sm text-danger">{error}</p>}

            {ok ? (
              <>
                <p role="status" className="mb-4 text-sm text-ink">{ok}</p>
                <a href="/login" className="block text-center text-sm font-medium text-ink-soft hover:text-ink">
                  Ir al login
                </a>
              </>
            ) : (
              <>
                <button type="submit" disabled={loading}
                  className="w-full rounded-lg bg-brand-strong py-2 font-bold text-surface hover:bg-brand-deep disabled:opacity-60">
                  {loading ? "Guardando…" : "Cambiar contraseña"}
                </button>
                <a href="/login" className="mt-4 block text-center text-sm font-medium text-ink-soft hover:text-ink">
                  Volver al login
                </a>
              </>
            )}
          </form>
        )}
      </div>
    </main>
  );
}
