import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import CambiarContrasenaPage from "./page";
import { navigateTo } from "@/lib/navigation";

const mockUseAuth = jest.fn();
jest.mock("@/contexts/auth", () => ({ useAuth: () => mockUseAuth() }));
jest.mock("@/lib/navigation", () => ({ navigateTo: jest.fn() }));

const fetchMock = jest.fn();

beforeEach(() => {
  fetchMock.mockReset();
  (navigateTo as jest.Mock).mockReset();
  mockUseAuth.mockReset();
  mockUseAuth.mockReturnValue({ user: { id: "u1", nombre: "Ana", rol: "SOCIO" } });
  global.fetch = fetchMock as unknown as typeof fetch;
});

const res = (status: number, body: unknown) => ({ ok: status < 300, status, json: async () => body });

async function completar(actual: string, nueva: string, repetir: string) {
  const user = userEvent.setup();
  render(<CambiarContrasenaPage />);
  await user.type(screen.getByLabelText(/contraseña actual/i), actual);
  await user.type(screen.getByLabelText(/^contraseña nueva$/i), nueva);
  await user.type(screen.getByLabelText(/repetir contraseña nueva/i), repetir);
  return user;
}

describe("CambiarContrasenaPage", () => {
  it("muestra el título, la ayuda y el enlace para volver al home del rol", () => {
    render(<CambiarContrasenaPage />);
    expect(screen.getByRole("heading", { name: /cambiar contraseña/i })).toBeInTheDocument();
    expect(screen.getByText(/contraseña temporal que recibiste por correo/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /volver/i })).toHaveAttribute("href", "/home-socio");
  });

  it("valida en el cliente la longitud mínima sin llamar a la API", async () => {
    const user = await completar("Secreta123", "corta", "corta");
    await user.click(screen.getByRole("button", { name: /cambiar contraseña/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/al menos 8 caracteres/i);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("valida que las contraseñas nuevas coincidan", async () => {
    const user = await completar("Secreta123", "NuevaClave1", "NuevaClave2");
    await user.click(screen.getByRole("button", { name: /cambiar contraseña/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/no coinciden/i);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("valida que la nueva sea distinta de la actual", async () => {
    const user = await completar("Secreta123", "Secreta123", "Secreta123");
    await user.click(screen.getByRole("button", { name: /cambiar contraseña/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/distinta de la actual/i);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("envía solo actual y nueva, muestra el éxito y vuelve al home", async () => {
    fetchMock.mockResolvedValue(res(200, { success: true }));
    const user = await completar("Secreta123", "NuevaClave1", "NuevaClave1");
    await user.click(screen.getByRole("button", { name: /cambiar contraseña/i }));

    expect(fetchMock).toHaveBeenCalledWith("/api/auth/password", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ actual: "Secreta123", nueva: "NuevaClave1" }),
    }));
    expect(await screen.findByRole("status")).toHaveTextContent("Contraseña actualizada");
    await waitFor(() => expect(navigateTo).toHaveBeenCalledWith("/home-socio"), { timeout: 2000 });
  });

  it("muestra el mensaje del servidor cuando rechaza el cambio", async () => {
    fetchMock.mockResolvedValue(res(401, { code: "AUTH_INVALID", message: "La contraseña actual no es correcta" }));
    const user = await completar("mala", "NuevaClave1", "NuevaClave1");
    await user.click(screen.getByRole("button", { name: /cambiar contraseña/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent("La contraseña actual no es correcta");
    expect(navigateTo).not.toHaveBeenCalled();
  });
});
