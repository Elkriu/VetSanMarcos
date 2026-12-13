// @vitest-environment jsdom

import { test, expect, vi, beforeEach, afterEach } from "vitest";
import type { Mock } from "vitest";
import type { Sesion } from "../datos/usuarios";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import FormularioLogin from "../componentes/organismos/FormularioLogin";
import { AuthContext } from "../contexto/AuthContext";

const usuarioApi = (rol: string) => ({
    token: "jwt",
    usuario: { id: 1, run: null, nombre: "Ana Rojas", email: "ana@gmail.com", rol, suspendido: false, fechaCreacion: "" },
});

let iniciarSesion: Mock<(sesion: Sesion) => void>;
let alerta: Mock<(mensaje?: string) => void>;

beforeEach(() => {
    iniciarSesion = vi.fn<(sesion: Sesion) => void>();
    alerta = vi.fn<(mensaje?: string) => void>();
    vi.stubGlobal("alert", alerta);
});

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

const responder = (status: number, cuerpo: unknown) =>
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(cuerpo), { status })));

const montar = () =>
    render(
        <AuthContext.Provider value={{ sesion: null, cargando: false, iniciarSesion, cerrarSesion: () => {} }}>
            <MemoryRouter initialEntries={["/login"]}>
                <Routes>
                    <Route path="/login" element={<FormularioLogin />} />
                    <Route path="/admin" element={<p>Panel admin</p>} />
                    <Route path="/recepcion" element={<p>Panel recepción</p>} />
                    <Route path="/" element={<p>Inicio</p>} />
                </Routes>
            </MemoryRouter>
        </AuthContext.Provider>,
    );

const ingresar = (correo: string, clave: string) => {
    fireEvent.change(screen.getByLabelText("Correo electrónico"), { target: { value: correo } });
    fireEvent.change(screen.getByLabelText("Contraseña"), { target: { value: clave } });
    fireEvent.click(screen.getByRole("button", { name: "Ingresar" }));
};

test("pide correo y contraseña antes de llamar al backend", () => {
    const fetchSimulado = vi.fn();
    vi.stubGlobal("fetch", fetchSimulado);
    montar();

    fireEvent.click(screen.getByRole("button", { name: "Ingresar" }));

    expect(screen.getByText("Ingresa tu correo y contraseña.")).toBeTruthy();
    expect(screen.getByLabelText("Correo electrónico").className).toContain("is-invalid");
    expect(fetchSimulado).not.toHaveBeenCalled();
});

test.each([
    ["ADMINISTRADOR", "Panel admin"],
    ["RECEPCIONISTA", "Panel recepción"],
    ["CLIENTE", "Inicio"],
])("un usuario %s queda en su página correspondiente", async (rol, destino) => {
    responder(200, usuarioApi(rol));
    montar();

    ingresar("  ANA@gmail.com ", "Gato123!");

    expect(await screen.findByText(destino)).toBeTruthy();
    expect(iniciarSesion).toHaveBeenCalledWith(expect.objectContaining({ email: "ana@gmail.com", token: "jwt" }));
    expect(alerta).toHaveBeenCalledWith("¡Bienvenido, Ana Rojas! Redirigiendo...");
});

test("muestra el mensaje del backend cuando las credenciales son incorrectas", async () => {
    responder(401, { mensaje: "Correo o contraseña incorrectos" });
    montar();

    ingresar("ana@gmail.com", "malaClave1!");

    expect(await screen.findByText("Correo o contraseña incorrectos")).toBeTruthy();
    expect(iniciarSesion).not.toHaveBeenCalled();
});

test("avisa con una alerta cuando la cuenta está suspendida", async () => {
    responder(403, { mensaje: "La cuenta está suspendida" });
    montar();

    ingresar("ana@gmail.com", "Gato123!");

    await vi.waitFor(() => expect(alerta).toHaveBeenCalledWith("Acceso denegado: La cuenta está suspendida"));
});

test("muestra un mensaje genérico ante una respuesta inesperada", async () => {
    responder(200, {});
    montar();

    ingresar("ana@gmail.com", "Gato123!");

    expect(await screen.findByText("Ocurrió un error inesperado al iniciar sesión.")).toBeTruthy();
});
