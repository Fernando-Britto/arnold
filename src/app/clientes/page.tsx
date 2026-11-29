"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { ClienteForm } from "@/components/cliente-crud/cliente-form";
import { ClienteList } from "@/components/cliente-crud/cliente-list";
import { PanelHuella } from "@/components/cliente-crud/panel-huella";
import { useAuth } from "@/contexts/auth";
import { useNotifications } from "@/contexts/notifications";
import { handleApiError } from "@/utils/api-error";
import {
  fetchClientes,
  createCliente,
  updateCliente,
  deleteCliente,
} from "@/api/clientes";
import { fetchMembresias, type MembresiaDropdown } from "@/api/membresias";
import { registrarHuella } from "@/api/huellas-client";
import { Cliente } from "@/domains/cliente/cliente";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { CrudPageLayout, FormPanelShell, ListPanelShell } from "@/components/layout/crud-page-layout";
import { CrudActions } from "@/components/layout/crud-actions";
import { useModalA11y } from "@/hooks/use-modal-a11y";
import { formatMoney } from "@/utils/formatting";

export function ClientesPage() {
  const router = useRouter();
  const { user, isAuthenticated } = useAuth();
  const { notify } = useNotifications();

  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [membresias, setMembresias] = useState<MembresiaDropdown[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Cliente | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [confirmandoBorrado, setConfirmandoBorrado] = useState(false);
  const [borrando, setBorrando] = useState(false);
  const [tempPasswordModal, setTempPasswordModal] = useState<{
    visible: boolean;
    password: string;
  }>({ visible: false, password: "" });

  const [membresiasError, setMembresiasError] = useState(false);
  // El desplegable de membresías tiene su propia carga: el panel del form se muestra
  // desde el primer render (precarga) aunque la lista de clientes siga esperando la BD.
  const [membresiasLoading, setMembresiasLoading] = useState(true);

  // Esc + focus-trap + foco de retorno al trigger para el modal de contraseña temporal.
  const closeTempPassword = () =>
    setTempPasswordModal({ visible: false, password: "" });
  const tempPasswordDialogRef = useModalA11y<HTMLDivElement>(
    tempPasswordModal.visible,
    closeTempPassword
  );

  // Check authentication and authorization
  useEffect(() => {
    if (!isAuthenticated) {
      router.push("/login");
      return;
    }

    // Only ADMINISTRADOR and RECEPCIONISTA can access this page (RN-06)
    const allowedRoles = ["ADMINISTRADOR", "RECEPCIONISTA"];
    if (user && !allowedRoles.includes(user.rol)) {
      router.push("/home-socio");
      return;
    }
  }, [isAuthenticated, user, router]);

  // Fetch clientes and membresias on mount
  useEffect(() => {
    const loadData = async () => {
      try {
        setLoading(true);
        setMembresiasLoading(true);
        setError(null);
        // P-03: allSettled, no all. Si falla solo el desplegable de membresías, la lista de
        // clientes se sigue viendo (con un aviso); solo si fallan los clientes se muestra el error.
        const [clientesRes, membresiasRes] = await Promise.allSettled([
          fetchClientes(),
          fetchMembresias(),
        ]);
        if (clientesRes.status === "rejected") {
          throw clientesRes.reason;
        }
        setClientes(clientesRes.value);
        if (membresiasRes.status === "fulfilled") {
          setMembresias(membresiasRes.value);
          setMembresiasError(false);
        } else {
          setMembresias([]);
          setMembresiasError(true);
        }
      } catch (err) {
        setError(handleApiError(err, "No se pudieron cargar los clientes."));
      } finally {
        setLoading(false);
        setMembresiasLoading(false);
      }
    };

    if (isAuthenticated && user) {
      loadData();
    }
  }, [isAuthenticated, user]);

  // Build membership labels for ClienteList display.
  // P-26: este hook va ANTES de los `return` tempranos para que el orden de hooks sea estable
  // entre renders (isAuthenticated cambia sin romper `react-hooks/rules-of-hooks`).
  const membresiaLabels = useMemo(() => {
    const map: Record<string, string> = {};
    membresias.forEach((m) => {
      map[m.id] = `${m.nombre} - ${formatMoney(m.precio)}`;
    });
    return map;
  }, [membresias]);

  const handleSave = async (formData: {
    id?: string;
    nombre: string;
    dni: string;
    email: string;
    telefono?: string;
    membresiaAsignada: string;
    estadoCuenta: "Activa" | "Inactiva" | "Bloqueada";
    pin?: string;
    enrolarHuella?: boolean;
  }) => {
    try {
      setIsSaving(true);
      setError(null);

      let savedCliente: Cliente;
      let tempPassword: string | undefined;
      let idParaSeleccionar: string | null = null;

      if (formData.id) {
        // Update existing
        savedCliente = (await updateCliente(formData.id, {
          nombre: formData.nombre,
          dni: formData.dni,
          email: formData.email,
          telefono: formData.telefono,
          membresiaAsignada: formData.membresiaAsignada,
          estadoCuenta: formData.estadoCuenta,
          pin: formData.pin,
        })) as Cliente;

        // Update in list
        setClientes((prev) =>
          prev.map((c) => (c.id === formData.id ? savedCliente : c))
        );
        notify("success", "Cliente actualizado");
      } else {
        // Create new
        const result = await createCliente({
          nombre: formData.nombre,
          dni: formData.dni,
          email: formData.email,
          telefono: formData.telefono,
          membresiaAsignada: formData.membresiaAsignada,
          estadoCuenta: formData.estadoCuenta,
          pin: formData.pin,
        });

        savedCliente = result.cliente;
        tempPassword = result.tempPassword;

        // Add to list
        setClientes((prev) => [...prev, savedCliente]);
        notify("success", "Cliente creado");

        // El alta ya está confirmada: se deja seleccionado al cliente nuevo para que
        // `PanelHuella` siga la solicitud encolada.
        idParaSeleccionar = savedCliente.id;

        // Enrolamiento opcional: un fallo acá NO revierte el alta.
        if (formData.enrolarHuella) {
          try {
            await registrarHuella(savedCliente.id);
            notify("info", "Enrolamiento de huella enviado; acercá el dedo al lector");
          } catch (err) {
            notify(
              "error",
              handleApiError(err, "El cliente se creó, pero no se pudo iniciar el enrolamiento de huella.")
            );
          }
        }

        // Show tempPassword modal if present
        if (tempPassword) {
          setTempPasswordModal({ visible: true, password: tempPassword });
        }
      }

      // Reset form and selection
      setEditing(null);
      setSelectedId(idParaSeleccionar);
    } catch (err) {
      setError(handleApiError(err, "No se pudo guardar el cliente."));
      // H5: propaga el fallo para que el formulario NO se limpie cuando el alta falló.
      throw err;
    } finally {
      setIsSaving(false);
    }
  };

  // Segundo clic sobre la misma fila la cierra: el detalle vive sólo mientras está abierta.
  const handleSelect = (cliente: Cliente) => {
    setSelectedId((prev) => (prev === cliente.id ? null : cliente.id));
  };

  const handleModify = () => {
    const cliente = clientes.find((c) => c.id === selectedId) ?? null;
    if (cliente) setEditing(cliente);
  };

  const handleDelete = () => {
    if (!selectedId) return;
    setConfirmandoBorrado(true);
  };

  const confirmarBorrado = async () => {
    if (!selectedId) return;

    try {
      setBorrando(true);
      setError(null);
      await deleteCliente(selectedId);
      setClientes((prev) => prev.filter((c) => c.id !== selectedId));
      if (editing?.id === selectedId) {
        setEditing(null);
      }
      setSelectedId(null);
      notify("success", "Cliente eliminado");
    } catch (err) {
      setError(handleApiError(err, "No se pudo eliminar el cliente."));
    } finally {
      setBorrando(false);
      setConfirmandoBorrado(false);
    }
  };

  // Check if user is authorized before rendering
  const isAuthorized =
    isAuthenticated &&
    user &&
    ["ADMINISTRADOR", "RECEPCIONISTA"].includes(user.rol);

  if (!isAuthenticated) {
    return null; // Will redirect via useEffect
  }

  if (!isAuthorized) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-4">Acceso Denegado</h1>
          <p className="text-ink-muted">
            No tienes permiso para acceder a esta página.
          </p>
        </div>
      </div>
    );
  }

  return (
    <>
      <h1 className="sr-only">Clientes</h1>

      <ConfirmDialog
        open={confirmandoBorrado}
        title="Eliminar cliente"
        message="¿Estás seguro de que querés eliminar este cliente?"
        confirmLabel="Eliminar"
        danger
        confirmando={borrando}
        onConfirm={confirmarBorrado}
        onCancel={() => setConfirmandoBorrado(false)}
      />

      {membresiasError && (
        <div role="alert" className="mb-4 rounded-md border border-warning bg-warning-soft p-3 text-sm text-warning">
          No se pudieron cargar las membresías. Podés ver los clientes, pero no crear ni editar hasta que se
          recuperen. Recargá la página para reintentar.
        </div>
      )}

      {/* Temp password modal */}
      {tempPasswordModal.visible && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div
            ref={tempPasswordDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="temp-password-title"
            className="bg-surface rounded-lg p-6 max-w-sm"
          >
            <h2 id="temp-password-title" className="text-xl font-bold mb-4">
              Contraseña Temporal
            </h2>
            <p className="text-ink-muted mb-4">
              La contraseña temporal para el nuevo cliente es:
            </p>
            <div className="bg-surface-subtle p-3 rounded border border-border mb-4 font-mono text-center">
              {tempPasswordModal.password}
            </div>
            <p className="text-sm text-ink-muted mb-4">
              Comunica esta contraseña al cliente. Deberá cambiarla en su primer login.
            </p>
            <button
              type="button"
              onClick={closeTempPassword}
              className="w-full bg-brand-strong text-surface py-2 rounded hover:bg-brand-deep"
            >
              Aceptar
            </button>
          </div>
        </div>
      )}

      <CrudPageLayout
        section="clientes"
        breadcrumb="Clientes"
        error={error}
        actions={
          <CrudActions
            hasSelection={!!selectedId}
            onModify={handleModify}
            onDelete={handleDelete}
            searchTerm={searchTerm}
            onSearchChange={setSearchTerm}
            searchLabel="Buscar clientes"
            searchPlaceholder="Buscar por nombre, DNI o email..."
          />
        }
        formPanel={
          <FormPanelShell title={editing ? "Editar Cliente" : "Nuevo Cliente"}>
            <ClienteForm
              onSave={handleSave}
              onCancel={() => setEditing(null)}
              initialData={
                editing
                  ? {
                      id: editing.id,
                      nombre: editing.nombre,
                      dni: editing.dni,
                      email: editing.email,
                      telefono: editing.telefono,
                      membresiaAsignada: editing.membresiaAsignada,
                      estadoCuenta: editing.estadoCuenta,
                      fechaAlta: editing.fechaAlta,
                    }
                  : null
              }
              availableMembresias={membresias}
              isLoading={isSaving}
              membresiasLoading={membresiasLoading}
            />
            {selectedId && (
              <PanelHuella
                key={selectedId}
                socioId={selectedId}
                socioNombre={clientes.find((c) => c.id === selectedId)?.nombre}
              />
            )}
          </FormPanelShell>
        }
        listPanel={
          <ListPanelShell>
            <ClienteList
              clientes={clientes}
              selectedId={selectedId}
              onSelect={handleSelect}
              searchTerm={searchTerm}
              membresiaLabels={membresiaLabels}
              isLoading={loading}
            />
          </ListPanelShell>
        }
      />
    </>
  );
}

export default ClientesPage;
