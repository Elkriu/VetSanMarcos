// @vitest-environment jsdom

import { test, expect, vi, beforeEach, afterEach } from "vitest";
import type { Mock } from "vitest";
import { screen, fireEvent, cleanup, within } from "@testing-library/react";
import { simularBackend, montarApp, sesionDe, loginApi, productosDePrueba, Respuesta , type Manejador } from "./utilidades/backendSimulado";

const admin = sesionDe("Administrador", "Administrador", "admin@sanmarcos.cl");
let alerta: Mock<(mensaje?: string) => void>;
let confirmar: Mock<(mensaje?: string) => boolean>;

beforeEach(() => {
    alerta = vi.fn<(mensaje?: string) => void>();
    confirmar = vi.fn<(mensaje?: string) => boolean>(() => true);
    vi.stubGlobal("alert", alerta);
    vi.stubGlobal("confirm", confirmar);
});

afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.unstubAllGlobals();
});

const usuarioApi = (id: number, nombre: string, email: string, rol: string, suspendido = false, run: string | null = null) => ({
    id, run, nombre, email, rol, suspendido, fechaCreacion: "2026-11-01",
});

const usuarios = [
    usuarioApi(1, "Administrador", "admin@sanmarcos.cl", "ADMINISTRADOR", false, "111111111"),
    usuarioApi(2, "Camila Riquelme", "camila@sanmarcos.cl", "RECEPCIONISTA"),
    usuarioApi(3, "Pedro Soto", "pedro@gmail.com", "CLIENTE", true),
];

const resumen = {
    totalUsuarios: 3, usuariosActivos: 2, citasAgendadas: 4, totalProductos: 4,
    productosBajoStock: 1, totalBoletas: 6, ingresosTotales: 154990, mensajesTotales: 5, mensajesSinLeer: 2,
};

const montar = (rutas: Record<string, Manejador> = {}) => {
    const backend = simularBackend({
        "POST /auth/renovar": () => loginApi(admin),
        "GET /dashboard/resumen": () => resumen,
        "GET /usuarios": () => usuarios,
        "GET /citas": () => [{ id: 1, servicio: "Vacunación", tipoMascota: "Gato", fecha: "2026-12-20", hora: "10:00" }],
        "GET /productos": () => productosDePrueba,
        ...rutas,
    });
    montarApp("/admin", { sesion: admin });
    return backend;
};

const fila = (email: string) => screen.getByText(email).closest("tr") as HTMLElement;
const dialogo = () => within(screen.getByRole("dialog"));
const escribir = (etiqueta: string, valor: string) =>
    fireEvent.change(dialogo().getByLabelText(etiqueta), { target: { value: valor } });

test("muestra los indicadores del microservicio dashboard", async () => {
    montar();

    expect(await screen.findByText("$154.990")).toBeTruthy();
    expect(screen.getByText("6 boleta(s) emitidas")).toBeTruthy();
    expect(screen.getByText("2 / 3")).toBeTruthy();
    expect(screen.getByText("1 bajo stock")).toBeTruthy();
    expect(screen.getByText("2 mensaje(s) sin leer")).toBeTruthy();
});

test("lista usuarios, citas e inventario en un solo panel", async () => {
    montar();

    await screen.findByText("pedro@gmail.com");
    expect(within(fila("pedro@gmail.com")).getByText("Suspendido")).toBeTruthy();
    expect(within(fila("pedro@gmail.com")).getByRole("button", { name: "Activar" })).toBeTruthy();
    expect(within(fila("camila@sanmarcos.cl")).getByText("Recepcionista")).toBeTruthy();
    expect(await screen.findByText("Vacunación")).toBeTruthy();
    expect(await screen.findByText("Alimento Premium Perro")).toBeTruthy();
    expect(screen.getByRole("link", { name: "🌐 Ver Sitio Público" }).getAttribute("href")).toBe("/");
    expect(screen.getByText("©2009-2026 Veterinaria San Marcos - Módulo Administrativo Seguro.")).toBeTruthy();
});

test("crea un usuario validando los campos del formulario", async () => {
    const { peticiones } = montar({ "POST /usuarios": () => usuarioApi(4, "Luis Mora", "luis@gmail.com", "RECEPCIONISTA") });
    await screen.findByText("pedro@gmail.com");

    fireEvent.click(screen.getByRole("button", { name: "+ Nuevo Usuario" }));
    escribir("RUN (opcional, sin puntos ni guion)", "12");
    fireEvent.click(dialogo().getByRole("button", { name: "Guardar" }));

    expect(dialogo().getByText(/El RUN debe tener entre 8 y 9 caracteres/)).toBeTruthy();
    expect(dialogo().getByText("El nombre solo debe contener letras.")).toBeTruthy();
    expect(dialogo().getByText(/Ingrese un correo válido/)).toBeTruthy();
    expect(dialogo().getByText(/La contraseña debe tener de 4 a 10 caracteres/)).toBeTruthy();

    escribir("RUN (opcional, sin puntos ni guion)", "");
    escribir("Nombre", "Luis Mora");
    escribir("Correo electrónico", " LUIS@gmail.com ");
    escribir("Contraseña (4 a 10 caracteres)", "Perro12!");
    escribir("Rol", "Recepcionista");
    fireEvent.click(dialogo().getByRole("button", { name: "Guardar" }));

    expect(await screen.findByText("luis@gmail.com")).toBeTruthy();
    expect(peticiones.find((p) => p.metodo === "POST" && p.ruta === "/usuarios")?.cuerpo).toEqual({
        nombre: "Luis Mora", email: "luis@gmail.com", password: "Perro12!", rol: "RECEPCIONISTA",
    });
    expect(screen.queryByRole("dialog")).toBeNull();
});

test("edita un usuario sin exigir una nueva contraseña", async () => {
    const { peticiones } = montar({ "PUT /usuarios/:id": () => usuarioApi(2, "Camila Riquelme Díaz", "camila@sanmarcos.cl", "RECEPCIONISTA") });
    await screen.findByText("camila@sanmarcos.cl");

    fireEvent.click(within(fila("camila@sanmarcos.cl")).getByRole("button", { name: "Editar" }));
    expect((dialogo().getByLabelText("Nombre") as HTMLInputElement).value).toBe("Camila Riquelme");
    escribir("Nombre", "Camila Riquelme Díaz");
    fireEvent.click(dialogo().getByRole("button", { name: "Guardar" }));

    expect(await screen.findByText("Camila Riquelme Díaz")).toBeTruthy();
    expect(peticiones.find((p) => p.metodo === "PUT")).toMatchObject({ ruta: "/usuarios/2" });
});

test("protege al administrador principal", async () => {
    const { peticiones } = montar();
    await screen.findByText("admin@sanmarcos.cl");
    const principal = fila("admin@sanmarcos.cl");

    fireEvent.click(within(principal).getByRole("button", { name: "Suspender" }));
    expect(alerta).toHaveBeenCalledWith("No se puede suspender al administrador principal.");

    fireEvent.click(within(principal).getByRole("button", { name: "Eliminar" }));
    expect(alerta).toHaveBeenCalledWith("No se puede eliminar al administrador principal.");

    fireEvent.click(within(principal).getByRole("button", { name: "Editar" }));
    escribir("Rol", "Cliente");
    fireEvent.click(dialogo().getByRole("button", { name: "Guardar" }));
    expect(alerta).toHaveBeenCalledWith("No se puede cambiar el rol ni el correo del administrador principal.");

    expect(peticiones.some((p) => ["PUT", "PATCH", "DELETE"].includes(p.metodo))).toBe(false);
});

test("suspende, reactiva y elimina usuarios", async () => {
    const { peticiones } = montar({
        "PATCH /usuarios/:id/suspension": () => usuarioApi(2, "Camila Riquelme", "camila@sanmarcos.cl", "RECEPCIONISTA", true),
        "DELETE /usuarios/:id": () => undefined,
    });
    await screen.findByText("camila@sanmarcos.cl");

    fireEvent.click(within(fila("camila@sanmarcos.cl")).getByRole("button", { name: "Suspender" }));
    expect(await within(fila("camila@sanmarcos.cl")).findByRole("button", { name: "Activar" })).toBeTruthy();

    confirmar.mockReturnValueOnce(false);
    fireEvent.click(within(fila("pedro@gmail.com")).getByRole("button", { name: "Eliminar" }));
    expect(peticiones.some((p) => p.metodo === "DELETE")).toBe(false);

    fireEvent.click(within(fila("pedro@gmail.com")).getByRole("button", { name: "Eliminar" }));
    await vi.waitFor(() => expect(screen.queryByText("pedro@gmail.com")).toBeNull());
    expect(confirmar).toHaveBeenLastCalledWith("¿Estás seguro de eliminar al usuario pedro@gmail.com?");
});

test("muestra en el campo correspondiente los duplicados que informa el backend", async () => {
    let respuesta = new Respuesta(409, { mensaje: "El RUN ya está registrado" });
    montar({ "POST /usuarios": () => respuesta });
    await screen.findByText("pedro@gmail.com");

    fireEvent.click(screen.getByRole("button", { name: "+ Nuevo Usuario" }));
    escribir("RUN (opcional, sin puntos ni guion)", "123456789");
    escribir("Nombre", "Luis");
    escribir("Correo electrónico", "luis@gmail.com");
    escribir("Contraseña (4 a 10 caracteres)", "Perro12!");
    fireEvent.click(dialogo().getByRole("button", { name: "Guardar" }));
    expect(await dialogo().findByText("El RUN ya está registrado")).toBeTruthy();

    respuesta = new Respuesta(409, { mensaje: "El correo ya está registrado" });
    fireEvent.click(dialogo().getByRole("button", { name: "Guardar" }));
    expect(await dialogo().findByText("El correo ya está registrado")).toBeTruthy();

    respuesta = new Respuesta(400, { mensaje: "Datos inválidos", errores: { nombre: "Nombre demasiado corto" } });
    fireEvent.click(dialogo().getByRole("button", { name: "Guardar" }));
    expect(await dialogo().findByText("Nombre demasiado corto")).toBeTruthy();

    respuesta = new Respuesta(500, { mensaje: "Error interno" });
    fireEvent.click(dialogo().getByRole("button", { name: "Guardar" }));
    await vi.waitFor(() => expect(alerta).toHaveBeenCalledWith("Error interno"));
});

test("si los servicios fallan muestra cada error y oculta los indicadores", async () => {
    montar({
        "GET /dashboard/resumen": () => new Respuesta(503, { mensaje: "Dashboard caído" }),
        "GET /usuarios": () => new Respuesta(503, { mensaje: "Usuarios no disponible" }),
        "GET /citas": () => new Respuesta(503, { mensaje: "Citas no disponible" }),
    });

    expect(await screen.findByText("Usuarios no disponible")).toBeTruthy();
    expect(await screen.findByText("Citas no disponible")).toBeTruthy();
    expect(screen.queryByText("Ingresos en Tienda")).toBeNull();
});

test("avisa si falla la suspensión o la eliminación", async () => {
    montar({
        "PATCH /usuarios/:id/suspension": () => new Respuesta(500, { mensaje: "No se pudo suspender" }),
        "DELETE /usuarios/:id": () => new Respuesta(500, { mensaje: "No se pudo eliminar" }),
    });
    await screen.findByText("pedro@gmail.com");

    fireEvent.click(within(fila("pedro@gmail.com")).getByRole("button", { name: "Activar" }));
    await vi.waitFor(() => expect(alerta).toHaveBeenCalledWith("No se pudo suspender"));

    fireEvent.click(within(fila("pedro@gmail.com")).getByRole("button", { name: "Eliminar" }));
    await vi.waitFor(() => expect(alerta).toHaveBeenCalledWith("No se pudo eliminar"));
});

test("cerrar sesión vuelve al sitio público y borra la sesión", async () => {
    montar();
    await screen.findByText("pedro@gmail.com");

    fireEvent.click(screen.getByRole("button", { name: "Cerrar Sesión" }));

    expect(await screen.findByRole("heading", { name: "Iniciar Sesión" })).toBeTruthy();
    expect(localStorage.getItem("sesion_activa")).toBeNull();
});
