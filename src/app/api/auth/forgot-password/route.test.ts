/** @jest-environment node */
import { NextRequest } from "next/server";

jest.unmock("next/server");
jest.mock("@/api/password-reset", () => ({ solicitarResetPassword: jest.fn() }));

import { solicitarResetPassword } from "@/api/password-reset";
import { POST } from "./route";

const mockSolicitar = solicitarResetPassword as jest.MockedFunction<typeof solicitarResetPassword>;

const mensaje =
  "Si el email está registrado, te enviamos un link para recuperar tu contraseña.";

const req = (body: unknown) =>
  new NextRequest("http://localhost:3000/api/auth/forgot-password", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  });
const rawReq = (raw: string) =>
  new NextRequest("http://localhost:3000/api/auth/forgot-password", {
    method: "POST",
    body: raw,
    headers: { "content-type": "application/json" },
  });

beforeEach(() => jest.clearAllMocks());

describe("POST /api/auth/forgot-password", () => {
  it("200 con el mensaje genérico cuando el email existe", async () => {
    mockSolicitar.mockResolvedValueOnce({ status: 200, body: { success: true } });

    const res = await POST(req({ email: "ana@arnold.gym" }));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, message: mensaje });
    expect(mockSolicitar).toHaveBeenCalledWith({ email: "ana@arnold.gym" });
  });

  it("200 con el mismo mensaje cuando el email no existe (anti-enumeración)", async () => {
    mockSolicitar.mockResolvedValueOnce({ status: 200, body: { success: true } });

    const res = await POST(req({ email: "nadie@arnold.gym" }));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, message: mensaje });
  });

  it("sigue siendo 200 aunque el servicio devuelva un 400 de validación", async () => {
    mockSolicitar.mockResolvedValueOnce({
      status: 400,
      body: { code: "VALIDATION_ERROR", message: "detalle interno" },
    });

    const res = await POST(req({ email: "" }));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, message: mensaje });
  });

  it("200 con JSON inválido y no llama al servicio", async () => {
    const res = await POST(rawReq("{no-es-json"));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, message: mensaje });
    expect(mockSolicitar).not.toHaveBeenCalled();
  });

  it("200 aunque el servicio lance, sin revelar nada", async () => {
    mockSolicitar.mockRejectedValueOnce(new Error("db caída"));

    const res = await POST(req({ email: "ana@arnold.gym" }));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, message: mensaje });
  });
});
