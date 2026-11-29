# Huella en el alta de cliente

## Objetivo

Que recepción pueda crear el cliente y enrolar su huella en un solo flujo desde la pantalla
" Nuevo Cliente", sin tener que volver a seleccionar la fila.

## Problema

Hoy el alta crea `Usuario + Socio` y el panel de huella (`PanelHuella`) solo aparece cuando hay una
fila seleccionada en la tabla. `handleSave` limpia `selectedId` justo después de crear, así que el
panel se desmonta y el recepcionista tiene que buscar al cliente recién creado para enrolar.

El backend exige `socioId` existente y consentimiento explícito, así que el enrolamiento no puede
ir dentro de la transacción del alta sin un refactor del repositorio.

## Alcance

- `ClienteForm`: bloque "Huella digital (opcional)" junto al PIN, solo en alta. Un checkbox que
  oficia de consentimiento ("El cliente autoriza el registro de su huella").
- `page.tsx`: si se pidió huella, tras crear el cliente se encola el enrolamiento
  (`registrarHuella`) y se deja seleccionado al cliente nuevo para que `PanelHuella` muestre el
  estado y haga polling.
- Un fallo del enrolamiento no invalida el alta: el cliente queda creado y se informa el fallo.

## Fuera de alcance

- Backend, endpoint combinado y atomicidad cliente+huella.
- Cambios en la máquina de estados de `SolicitudDeHuella`.

## Tareas

- [ ] T1 · `ClienteForm`: estado `consentimientoHuella`, bloque UI en alta, `enrolarHuella` en el
      payload de `onSave` y reset post-alta.
- [ ] T2 · `page.tsx`: `registrarHuella` tras crear, selección del cliente nuevo y mensaje de fallo
      parcial.
- [ ] T3 · Tests de `cliente-form` y de `page` (alta con huella, fallo de huella no revierte el alta).
- [ ] T4 · Verificación: jest de las suites afectadas y `tsc --noEmit`.

## Criterios de aceptación

- En "Nuevo Cliente" se ve el checkbox de huella junto al PIN; en "Editar Cliente" no.
- Con el checkbox tildado, al guardar se llama `registrarHuella` con el id del cliente creado y el
  panel de huella queda visible esperando al sensor.
- Si `registrarHuella` falla, el cliente sigue creado y aparece el error sin perder los datos.

## Checks

- `npx jest src/components/cliente-crud/cliente-form.test.tsx src/app/clientes/page.test.tsx`
- `npx tsc --noEmit`
