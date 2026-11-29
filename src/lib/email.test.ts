import { enviarEmail, type EnvioEmail } from "./email";

const envio: EnvioEmail = {
  to: "ana@example.com",
  subject: "Tu cuenta en Arnold",
  html: "<p>Contraseña temporal TempPass-ABCD1234</p>",
  text: "Contraseña temporal TempPass-ABCD1234",
};

const envConfigurado = {
  EMAIL_API_KEY: "re_test",
  EMAIL_FROM: "Arnold <no-responder@arnold.test>",
};

describe("enviarEmail", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("sin configuración devuelve NO_CONFIGURADO, no llama a fetch y no loguea el contenido", async () => {
    const info = jest.spyOn(console, "info").mockImplementation(() => {});
    const fetchImpl = jest.fn();

    const resultado = await enviarEmail(envio, { env: {}, fetchImpl });

    expect(resultado).toEqual({ enviado: false, motivo: "NO_CONFIGURADO" });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(info).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(info.mock.calls)).not.toContain("TempPass-ABCD1234");
  });

  it("con configuración y 2xx hace el POST con URL, headers y body", async () => {
    const fetchImpl = jest.fn().mockResolvedValue({ ok: true, status: 200 });

    const resultado = await enviarEmail(envio, { env: envConfigurado, fetchImpl });

    expect(resultado).toEqual({ enviado: true });
    expect(fetchImpl).toHaveBeenCalledTimes(1);

    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.method).toBe("POST");
    expect(init.headers).toEqual({
      Authorization: "Bearer re_test",
      "Content-Type": "application/json",
    });
    expect(JSON.parse(init.body as string)).toEqual({
      from: "Arnold <no-responder@arnold.test>",
      to: ["ana@example.com"],
      subject: "Tu cuenta en Arnold",
      html: envio.html,
      text: envio.text,
    });
  });

  it("con respuesta no-2xx devuelve ERROR", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    const fetchImpl = jest.fn().mockResolvedValue({ ok: false, status: 500 });

    const resultado = await enviarEmail(envio, { env: envConfigurado, fetchImpl });

    expect(resultado).toEqual({ enviado: false, motivo: "ERROR" });
  });

  it("con AbortError devuelve TIMEOUT", async () => {
    const abortError = Object.assign(new Error("aborted"), { name: "AbortError" });
    const fetchImpl = jest.fn().mockRejectedValue(abortError);

    const resultado = await enviarEmail(envio, { env: envConfigurado, fetchImpl });

    expect(resultado).toEqual({ enviado: false, motivo: "TIMEOUT" });
  });

  it("con un error común devuelve ERROR y no lanza", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    const fetchImpl = jest.fn().mockRejectedValue(new Error("boom"));

    await expect(
      enviarEmail(envio, { env: envConfigurado, fetchImpl })
    ).resolves.toEqual({ enviado: false, motivo: "ERROR" });
  });
});
