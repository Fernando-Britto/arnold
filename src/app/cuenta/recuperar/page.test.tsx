import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import RecuperarPasswordPage from "./page";

const fetchMock = jest.fn();

beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock as unknown as typeof fetch;
  window.history.replaceState({}, "", "/cuenta/recuperar");
});

const res = (status: number, body: unknown) => ({ ok: status < 300, status, json: async () => body });

const AVISO =
  "Si el email está registrado, te enviamos un link para recuperar tu contraseña.";

describe("RecuperarPasswordPage — sin token", () => {
  it("envía el email, muestra siempre el mismo aviso y ofrece volver al login", async () => {
    fetchMock.mockResolvedValue(res(200, { success: true, message: AVISO }));
    const user = userEvent.setup();
    render(<RecuperarPasswordPage />);

    expect(await screen.findByRole("heading", { name: /recuperar contraseña/i })).toBeInTheDocument();
    await user.type(screen.getByLabelText(/email/i), "ana@arnold.gym");
    await user.click(screen.getByRole("button", { name: /enviar link/i }));

    expect(fetchMock).toHaveBeenCalledWith("/api/auth/forgot-password", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ email: "ana@arnold.gym" }),
    }));
    expect(await screen.findByRole("status")).toHaveTextContent(AVISO);
    expect(screen.getByRole("link", { name: /volver al login/i })).toHaveAttribute("href", "/login");
  });

  it("si falla la red muestra un error de conexión sin revelar existencia", async () => {
    fetchMock.mockRejectedValue(new Error("net"));
    const user = userEvent.setup();
    render(<RecuperarPasswordPage />);

    await user.type(await screen.findByLabelText(/email/i), "ana@arnold.gym");
    await user.click(screen.getByRole("button", { name: /enviar link/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/no se pudo conectar/i);
  });
});

describe("RecuperarPasswordPage — con token", () => {
  beforeEach(() => {
    window.history.pushState({}, "", "/cuenta/recuperar?token=abc");
  });

  const renderConToken = async () => {
    const user = userEvent.setup();
    const utils = render(<RecuperarPasswordPage />);
    await screen.findByRole("heading", { name: /nueva contraseña/i });
    return { user, ...utils };
  };

  it("valida que los campos estén completos", async () => {
    const { container } = await renderConToken();

    fireEvent.submit(container.querySelector("form")!);

    expect(await screen.findByRole("alert")).toHaveTextContent(/completá todos los campos/i);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rechaza una contraseña de menos de 8 caracteres", async () => {
    const { user } = await renderConToken();

    await user.type(screen.getByLabelText(/nueva contraseña/i), "corta");
    await user.type(screen.getByLabelText(/repetir contraseña/i), "corta");
    await user.click(screen.getByRole("button", { name: /cambiar contraseña/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/al menos 8 caracteres/i);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rechaza contraseñas que no coinciden", async () => {
    const { user } = await renderConToken();

    await user.type(screen.getByLabelText(/nueva contraseña/i), "NuevaClave123");
    await user.type(screen.getByLabelText(/repetir contraseña/i), "OtraClave123");
    await user.click(screen.getByRole("button", { name: /cambiar contraseña/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/no coinciden/i);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("envía el token del link y confirma en éxito", async () => {
    fetchMock.mockResolvedValue(res(200, { success: true }));
    const { user } = await renderConToken();

    await user.type(screen.getByLabelText(/nueva contraseña/i), "NuevaClave123");
    await user.type(screen.getByLabelText(/repetir contraseña/i), "NuevaClave123");
    await user.click(screen.getByRole("button", { name: /cambiar contraseña/i }));

    expect(fetchMock).toHaveBeenCalledWith("/api/auth/reset-password", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ token: "abc", nueva: "NuevaClave123" }),
    }));
    expect(await screen.findByRole("status")).toHaveTextContent(/contraseña actualizada/i);
    expect(screen.getByRole("link", { name: /ir al login/i })).toHaveAttribute("href", "/login");
  });

  it("muestra el mensaje del servidor cuando el token no sirve", async () => {
    fetchMock.mockResolvedValue(res(400, {
      code: "VALIDATION_ERROR",
      message: "El link no es válido o venció. Pedí uno nuevo.",
    }));
    const { user } = await renderConToken();

    await user.type(screen.getByLabelText(/nueva contraseña/i), "NuevaClave123");
    await user.type(screen.getByLabelText(/repetir contraseña/i), "NuevaClave123");
    await user.click(screen.getByRole("button", { name: /cambiar contraseña/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/no es válido o venció/i);
  });
});
