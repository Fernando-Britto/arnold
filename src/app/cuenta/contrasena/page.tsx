"use client";

import React, { useState } from "react";
import { navigateTo } from "@/lib/navigation";
import { homeRouteForRole } from "@/lib/authorization";
import { useAuth } from "@/contexts/auth";

export default function CambiarContrasenaPage() {
  const { user } = useAuth();
  const [actual, setActual] = useState("");
  const [nueva, setNueva] = useState("");
  const [repetir, setRepetir] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const volver = homeRouteForRole(user?.rol ?? "SOCIO");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setOk(null);

    if (!actual || !nueva || !repetir) {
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
    if (nueva === actual) {
      setError("La contraseña nueva debe ser distinta de la actual");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ actual, nueva }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message ?? "No se pudo cambiar la contraseña");
        setLoading(false);
        return;
      }
      setOk("Contraseña actualizada");
      // Breve pausa para que el mensaje se vea antes de volver al home.
      window.setTimeout(() => navigateTo(volver), 600);
    } catch {
      setError("No se pudo conectar con el servidor");
      setLoading(false);
    }
  }

  const input =
    "w-full rounded-lg border border-border px-3 py-2 text-ink focus:outline-none focus:ring-2 focus:ring-brand";

  return (
    <main className="flex min-h-screen items-center justify-center bg-surface-hover px-4">
      <form onSubmit={handleSubmit} className="w-full max-w-sm rounded-xl bg-surface p-8 shadow-[0px_1px_3px_rgba(0,0,0,0.1)]">
        <h1 className="mb-2 text-xl font-bold text-ink">Cambiar contraseña</h1>
        <p className="mb-6 text-sm text-ink-soft">
          Por seguridad, cambiá la contraseña temporal que recibiste por correo.
        </p>

        <label htmlFor="actual" className="mb-1 block text-sm font-medium text-ink-soft">Contraseña actual</label>
        <input id="actual" type="password" required autoComplete="current-password" value={actual}
          onChange={(e) => setActual(e.target.value)} className={`${input} mb-4`} />

        <label htmlFor="nueva" className="mb-1 block text-sm font-medium text-ink-soft">Contraseña nueva</label>
        <input id="nueva" type="password" required autoComplete="new-password" value={nueva}
          onChange={(e) => setNueva(e.target.value)} className={`${input} mb-4`} />

        <label htmlFor="repetir" className="mb-1 block text-sm font-medium text-ink-soft">Repetir contraseña nueva</label>
        <input id="repetir" type="password" required autoComplete="new-password" value={repetir}
          onChange={(e) => setRepetir(e.target.value)} className={`${input} mb-4`} />

        {error && <p role="alert" className="mb-4 text-sm text-danger">{error}</p>}
        {ok && <p role="status" className="mb-4 text-sm text-ink">{ok}</p>}

        <button type="submit" disabled={loading}
          className="w-full rounded-lg bg-brand-strong py-2 font-bold text-surface hover:bg-brand-deep disabled:opacity-60">
          {loading ? "Guardando…" : "Cambiar contraseña"}
        </button>

        <a href={volver} className="mt-4 block text-center text-sm font-medium text-ink-soft hover:text-ink">
          Volver
        </a>
      </form>
    </main>
  );
}
