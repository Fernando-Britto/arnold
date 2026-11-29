import { emailCuentaCreada } from "./cuenta-creada";

const datos = {
  nombre: "Ana García",
  email: "ana@example.com",
  passwordTemporal: "TempPass-ABCD1234",
  urlLogin: "https://arnold.test/login",
};

describe("emailCuentaCreada", () => {
  it("incluye contraseña, email, link de login y la indicación de cambiarla en text y html", () => {
    const { subject, text, html } = emailCuentaCreada(datos);

    expect(subject).toBe("Tu cuenta en Arnold");
    for (const contenido of [text, html]) {
      expect(contenido).toContain(datos.passwordTemporal);
      expect(contenido).toContain(datos.email);
      expect(contenido).toContain(datos.urlLogin);
      expect(contenido).toContain("cambiá la contraseña");
    }
  });

  it("escapa HTML del nombre", () => {
    const { html } = emailCuentaCreada({
      ...datos,
      nombre: '<script>alert("xss")</script>',
    });

    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });
});
