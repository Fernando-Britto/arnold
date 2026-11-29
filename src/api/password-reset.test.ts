import { createHash } from "crypto";
import { comparePassword } from "@/lib/auth";
import { enviarEmail } from "@/lib/email";
import { revokeRefreshChain } from "@/lib/refresh-token";
import { prisma } from "@/lib/db";
import { resetPassword, solicitarResetPassword } from "./password-reset";

jest.mock("@/lib/db", () => ({
  prisma: {
    usuario: { findFirst: jest.fn(), update: jest.fn() },
    passwordResetToken: {
      updateMany: jest.fn(),
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    $transaction: jest.fn(),
  },
}));
jest.mock("@/lib/email", () => ({ enviarEmail: jest.fn() }));
jest.mock("@/lib/refresh-token", () => ({ revokeRefreshChain: jest.fn() }));

const findFirst = prisma.usuario.findFirst as jest.Mock;
const updateUsuario = prisma.usuario.update as jest.Mock;
const updateMany = prisma.passwordResetToken.updateMany as jest.Mock;
const createToken = prisma.passwordResetToken.create as jest.Mock;
const findUnique = prisma.passwordResetToken.findUnique as jest.Mock;
const updateToken = prisma.passwordResetToken.update as jest.Mock;
const transaction = prisma.$transaction as jest.Mock;
const enviar = enviarEmail as jest.Mock;
const revocar = revokeRefreshChain as jest.Mock;

const sha256 = (valor: string) => createHash("sha256").update(valor).digest("hex");

const usuario = (over = {}) => ({
  id: "u1",
  nombre: "Ana",
  email: "ana@arnold.gym",
  estado: "ACTIVO",
  deletedAt: null,
  ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
  findFirst.mockReset();
  updateUsuario.mockReset();
  updateMany.mockReset();
  createToken.mockReset();
  findUnique.mockReset();
  updateToken.mockReset();
  transaction.mockReset();
  enviar.mockReset();
  revocar.mockReset();

  transaction.mockImplementation(async (fn: (tx: unknown) => unknown) => fn(prisma));
  updateMany.mockResolvedValue({ count: 0 });
  createToken.mockResolvedValue({ id: "prt-nuevo" });
  updateUsuario.mockResolvedValue({});
  updateToken.mockResolvedValue({});
  enviar.mockResolvedValue({ enviado: false, motivo: "NO_CONFIGURADO" });
  revocar.mockResolvedValue(undefined);
});

describe("solicitarResetPassword", () => {
  it("email desconocido → 200 sin crear token ni enviar", async () => {
    findFirst.mockResolvedValue(null);

    const r = await solicitarResetPassword({ email: "nadie@arnold.gym" });

    expect(r).toEqual({ status: 200, body: { success: true } });
    expect(findFirst).toHaveBeenCalledWith({
      where: { email: { equals: "nadie@arnold.gym", mode: "insensitive" }, deletedAt: null },
    });
    expect(transaction).not.toHaveBeenCalled();
    expect(createToken).not.toHaveBeenCalled();
    expect(enviar).not.toHaveBeenCalled();
  });

  it("email no string → 200 sin consultar la base", async () => {
    const r = await solicitarResetPassword({ email: 123 });

    expect(r.status).toBe(200);
    expect(findFirst).not.toHaveBeenCalled();
    expect(enviar).not.toHaveBeenCalled();
  });

  it("usuario inactivo → 200 sin crear token ni enviar", async () => {
    findFirst.mockResolvedValue(usuario({ estado: "INACTIVO" }));

    const r = await solicitarResetPassword({ email: "ana@arnold.gym" });

    expect(r.status).toBe(200);
    expect(createToken).not.toHaveBeenCalled();
    expect(enviar).not.toHaveBeenCalled();
  });

  it("email existente → invalida previos, guarda solo el hash y envía el link", async () => {
    findFirst.mockResolvedValue(usuario());

    const r = await solicitarResetPassword({ email: "  ANA@Arnold.Gym " });

    expect(r).toEqual({ status: 200, body: { success: true } });
    expect(findFirst).toHaveBeenCalledWith({
      where: { email: { equals: "ana@arnold.gym", mode: "insensitive" }, deletedAt: null },
    });
    expect(updateMany).toHaveBeenCalledWith({
      where: { usuarioId: "u1", usedAt: null },
      data: { usedAt: expect.any(Date) },
    });
    expect(createToken).toHaveBeenCalledTimes(1);

    const guardado = createToken.mock.calls[0][0].data;
    expect(guardado.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(guardado.expiresAt.getTime()).toBeGreaterThan(Date.now());
    expect(guardado.expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + 31 * 60_000);

    expect(enviar).toHaveBeenCalledTimes(1);
    const correo = enviar.mock.calls[0][0];
    expect(correo.to).toBe("ana@arnold.gym");
    expect(correo.subject).toBe("Recuperá tu contraseña de Arnold");
    expect(correo.text).toContain("/cuenta/recuperar?token=");
    expect(correo.html).toContain("/cuenta/recuperar?token=");

    // El hash guardado corresponde al token del link, nunca al token en claro.
    const token = correo.text.match(/token=([^\s]+)/)![1];
    expect(guardado.tokenHash).toBe(sha256(token));
    expect(guardado.tokenHash).not.toBe(token);
  });

  it("email válido pero inexistente devuelve el mismo 200 que uno existente", async () => {
    findFirst.mockResolvedValueOnce(null);
    const inexistente = await solicitarResetPassword({ email: "nadie@arnold.gym" });
    findFirst.mockResolvedValueOnce(usuario());
    const existente = await solicitarResetPassword({ email: "ana@arnold.gym" });

    expect(inexistente).toEqual(existente);
  });
});

describe("resetPassword", () => {
  const fila = (over = {}) => ({
    id: "prt1",
    usuarioId: "u1",
    tokenHash: sha256("token-valido"),
    expiresAt: new Date(Date.now() + 10 * 60_000),
    usedAt: null,
    usuario: { id: "u1", estado: "ACTIVO", deletedAt: null },
    ...over,
  });

  it.each([
    ["inexistente", null],
    ["vencido", fila({ expiresAt: new Date(Date.now() - 1000) })],
    ["usado", fila({ usedAt: new Date() })],
    ["de usuario borrado", fila({ usuario: { id: "u1", estado: "ACTIVO", deletedAt: new Date() } })],
    ["de usuario inactivo", fila({ usuario: { id: "u1", estado: "INACTIVO", deletedAt: null } })],
  ])("token %s → 400 genérico", async (_caso, valor) => {
    findUnique.mockResolvedValue(valor);

    const r = await resetPassword({ token: "token-valido", nueva: "NuevaClave123" });

    expect(r).toEqual({
      status: 400,
      body: { code: "VALIDATION_ERROR", message: "El link no es válido o venció. Pedí uno nuevo." },
    });
    expect(updateUsuario).not.toHaveBeenCalled();
    expect(revocar).not.toHaveBeenCalled();
  });

  it.each([[""], [123], [null]])("token inválido (%j) → 400 genérico sin consultar", async (token) => {
    const r = await resetPassword({ token, nueva: "NuevaClave123" });

    expect(r.status).toBe(400);
    expect((r.body as { message: string }).message).toContain("no es válido o venció");
    expect(findUnique).not.toHaveBeenCalled();
  });

  it.each([["corta"], ["1234567"]])("contraseña nueva demasiado corta (%s) → 400", async (nueva) => {
    const r = await resetPassword({ token: "token-valido", nueva });

    expect(r.status).toBe(400);
    expect((r.body as { message: string }).message).toContain("al menos 8 caracteres");
    expect(findUnique).not.toHaveBeenCalled();
  });

  it("contraseña nueva demasiado larga → 400", async () => {
    const r = await resetPassword({ token: "token-valido", nueva: "a".repeat(73) });

    expect(r.status).toBe(400);
    expect((r.body as { message: string }).message).toContain("demasiado larga");
  });

  it("token válido → cambia la contraseña, marca el token usado y revoca refresh", async () => {
    findUnique.mockResolvedValue(fila());

    const r = await resetPassword({ token: "token-valido", nueva: "NuevaClave123" });

    expect(r).toEqual({ status: 200, body: { success: true } });
    expect(findUnique).toHaveBeenCalledWith({
      where: { tokenHash: sha256("token-valido") },
      include: { usuario: true },
    });

    expect(updateUsuario).toHaveBeenCalledTimes(1);
    const cambio = updateUsuario.mock.calls[0][0];
    expect(cambio.where).toEqual({ id: "u1" });
    expect(cambio.data.debeCambiarPassword).toBe(false);
    expect(cambio.data.password).not.toBe("NuevaClave123");
    await expect(comparePassword("NuevaClave123", cambio.data.password)).resolves.toBe(true);

    expect(updateToken).toHaveBeenCalledWith({
      where: { id: "prt1" },
      data: { usedAt: expect.any(Date) },
    });
    expect(revocar).toHaveBeenCalledWith("u1");
  });

  it("si revocar la cadena falla, la respuesta sigue siendo 200", async () => {
    findUnique.mockResolvedValue(fila());
    revocar.mockRejectedValue(new Error("db"));
    const spy = jest.spyOn(console, "error").mockImplementation(() => {});

    const r = await resetPassword({ token: "token-valido", nueva: "NuevaClave123" });

    expect(r.status).toBe(200);
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});
