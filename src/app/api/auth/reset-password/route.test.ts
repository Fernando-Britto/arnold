/** @jest-environment node */
import { NextRequest } from "next/server";

jest.unmock("next/server");
jest.mock("@/api/password-reset", () => ({ resetPassword: jest.fn() }));

import { resetPassword } from "@/api/password-reset";
import { POST } from "./route";

const mockReset = resetPassword as jest.MockedFunction<typeof resetPassword>;

const req = (body: unknown) =>
  new NextRequest("http://localhost:3000/api/auth/reset-password", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  });

beforeEach(() => jest.clearAllMocks());

describe("POST /api/auth/reset-password", () => {
  it("200 en éxito y reenvía token y contraseña", async () => {
    mockReset.mockResolvedValueOnce({ status: 200, body: { success: true } });

    const res = await POST(req({ token: "abc", nueva: "NuevaClave123" }));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true });
    expect(mockReset).toHaveBeenCalledWith({ token: "abc", nueva: "NuevaClave123" });
  });

  it("400 con token inválido y propaga el mensaje", async () => {
    mockReset.mockResolvedValueOnce({
      status: 400,
      body: { code: "VALIDATION_ERROR", message: "El link no es válido o venció. Pedí uno nuevo." },
    });

    const res = await POST(req({ token: "vencido", nueva: "NuevaClave123" }));

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      code: "VALIDATION_ERROR",
      message: "El link no es válido o venció. Pedí uno nuevo.",
    });
    expect(mockReset).toHaveBeenCalledWith({ token: "vencido", nueva: "NuevaClave123" });
  });
});
