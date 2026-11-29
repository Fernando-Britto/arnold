import { emailRecuperarPassword } from "./recuperar-password";

const datos = {
  nombre: "Ana García",
  urlRecuperar: "https://arnold.test/cuenta/recuperar?token=abc123",
  minutos: 30,
};

describe("emailRecuperarPassword", () => {
  it("incluye el link y los minutos en text y html", () => {
    const { subject, text, html } = emailRecuperarPassword(datos);

    expect(subject).toBe("Recuperá tu contraseña de Arnold");
    for (const contenido of [text, html]) {
      expect(contenido).toContain(datos.urlRecuperar);
      expect(contenido).toContain("30 minutos");
      expect(contenido).toContain("una sola vez");
    }
  });

  it("escapa HTML del nombre y de la URL", () => {
    const { html } = emailRecuperarPassword({
      ...datos,
      nombre: '<script>alert("xss")</script>',
      urlRecuperar: "https://arnold.test/r?token=a&b=<x>",
    });

    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<x>");
    expect(html).toContain("&amp;");
  });
});
