/** @jest-environment node */
import { NextRequest } from "next/server";

jest.unmock("next/server");
jest.mock("@/lib/db", () => ({ prisma: {} }));
jest.mock("@/api/auth", () => ({ handleChangePassword: jest.fn() }));
jest.mock("@/lib/auth", () => ({
  ...jest.requireActual("@/lib/auth"),
  extractUserFromRequest: jest.fn(),
}));
jest.mock("@/lib/audit", () => ({ registrarOperacion: jest.fn() }));

import { handleChangePassword } from "@/api/auth";
import { extractUserFromRequest } from "@/lib/auth";
import { registrarOperacion } from "@/lib/audit";
import { POST } from "./route";

const mockChange = handleChangePassword as jest.Mock;
const mockUser = extractUserFromRequest as jest.Mock;
const mockAudit = registrarOperacion as jest.Mock;

const req = (body: unknown) =>
  new NextRequest("http://localhost:3000/api/auth/password", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  });
const rawReq = (raw: string) =>
  new NextRequest("http://localhost:3000/api/auth/password", {
    method: "POST",
    body: raw,
    headers: { "content-type": "application/json" },
  });

describe("POST /api/auth/password", () => {
  beforeEach(() => jest.clearAllMocks());

  it("401 sin sesión y no intenta cambiar nada", async () => {
    mockUser.mockReturnValue(null);
    const res = await POST(req({ actual: "Secreta123", nueva: "NuevaClave1" }));
    expect(res.status).toBe(401);
    expect((await res.json()).code).toBe("UNAUTHORIZED");
    expect(mockChange).not.toHaveBeenCalled();
    expect(mockAudit).not.toHaveBeenCalled();
  });

  it("400 si el cuerpo no es JSON válido", async () => {
    mockUser.mockReturnValue({ id: "u1", rol: "SOCIO" });
    const res = await POST(rawReq("{no-es-json"));
    expect(res.status).toBe(400);
    expect((await res.json()).code).toBe("VALIDATION_ERROR");
    expect(mockChange).not.toHaveBeenCalled();
  });

  it("200: cambia la contraseña y registra la auditoría sin exponerla", async () => {
    mockUser.mockReturnValue({ id: "u1", rol: "SOCIO" });
    mockChange.mockResolvedValue({ status: 200, body: { success: true } });

    const res = await POST(req({ actual: "Secreta123", nueva: "NuevaClave1" }));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true });
    expect(mockChange).toHaveBeenCalledWith({ usuarioId: "u1", actual: "Secreta123", nueva: "NuevaClave1" });
    expect(mockAudit).toHaveBeenCalledWith({
      tipoOperacion: "MODIFICACION",
      responsableId: "u1",
      detalles: { campo: "password" },
    });
    expect(JSON.stringify(mockAudit.mock.calls)).not.toContain("NuevaClave1");
  });

  it("propaga el error del handler sin auditar", async () => {
    mockUser.mockReturnValue({ id: "u1", rol: "SOCIO" });
    mockChange.mockResolvedValue({
      status: 401,
      body: { code: "AUTH_INVALID", message: "La contraseña actual no es correcta", recoverable: true },
    });

    const res = await POST(req({ actual: "mala", nueva: "NuevaClave1" }));

    expect(res.status).toBe(401);
    expect((await res.json()).message).toBe("La contraseña actual no es correcta");
    expect(mockAudit).not.toHaveBeenCalled();
  });
});
