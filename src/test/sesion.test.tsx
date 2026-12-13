// @vitest-environment jsdom

import { describe, test, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor, act } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import AuthProvider from "../contexto/AuthProvider";
import { AuthContext, type AuthContextoTipo } from "../contexto/AuthContext";
import { useAuth } from "../contexto/useAuth";
import RutaProtegida from "../componentes/organismos/RutaProtegida";
import { EVENTO_SESION_EXPIRADA } from "../utils/api";
import type { Sesion } from "../datos/usuarios";

const CLAVE = "sesion_activa";

const cliente: Sesion = { email: "ana@gmail.com", nombre: "Ana Rojas", rol: "Cliente", token: "jwt-viejo" };

const usuarioApi = { id: 1, run: null, nombre: "Ana Rojas", email: "ana@gmail.com", rol: "CLIENTE", suspendido: false, fechaCreacion: "" };

afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.unstubAllGlobals();
});

function EstadoSesion() {
    const { sesion, cargando, iniciarSesion, cerrarSesion } = useAuth();
    return (
        <div>
            <p data-testid="cargando">{String(cargando)}</p>
            <p data-testid="sesion">{sesion ? `${sesion.nombre}|${sesion.rol}|${sesion.token}` : "sin sesión"}</p>
            <button onClick={() => iniciarSesion(cliente)}>entrar</button>
            <button onClick={cerrarSesion}>salir</button>
        </div>
    );
}

const montar = () =>
    render(
        <AuthProvider>
            <EstadoSesion />
        </AuthProvider>,
    );

const textoSesion = () => screen.getByTestId("sesion").textContent;

describe("AuthProvider", () => {
    test("sin sesión guardada no llama al backend y termina de cargar", () => {
        const fetchSimulado = vi.fn();
        vi.stubGlobal("fetch", fetchSimulado);

        montar();

        expect(textoSesion()).toBe("sin sesión");
        expect(screen.getByTestId("cargando").textContent).toBe("false");
        expect(fetchSimulado).not.toHaveBeenCalled();
    });

    test("iniciar y cerrar sesión actualiza el estado y localStorage", () => {
        montar();

        fireEvent.click(screen.getByText("entrar"));
        expect(textoSesion()).toBe("Ana Rojas|Cliente|jwt-viejo");
        expect(JSON.parse(localStorage.getItem(CLAVE) ?? "null").token).toBe("jwt-viejo");

        fireEvent.click(screen.getByText("salir"));
        expect(textoSesion()).toBe("sin sesión");
        expect(localStorage.getItem(CLAVE)).toBeNull();
    });

    test("al recargar la página renueva el token de la sesión guardada", async () => {
        localStorage.setItem(CLAVE, JSON.stringify(cliente));
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
            new Response(JSON.stringify({ token: "jwt-nuevo", usuario: usuarioApi }), { status: 200 }),
        ));

        montar();
        expect(screen.getByTestId("cargando").textContent).toBe("true");

        await waitFor(() => expect(textoSesion()).toBe("Ana Rojas|Cliente|jwt-nuevo"));
        expect(screen.getByTestId("cargando").textContent).toBe("false");
    });

    test("si el backend rechaza el token (401) cierra la sesión", async () => {
        localStorage.setItem(CLAVE, JSON.stringify(cliente));
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
            new Response(JSON.stringify({ mensaje: "Token inválido" }), { status: 401 }),
        ));

        montar();

        await waitFor(() => expect(textoSesion()).toBe("sin sesión"));
        expect(localStorage.getItem(CLAVE)).toBeNull();
    });

    test("si la cuenta fue suspendida (403) cierra la sesión", async () => {
        localStorage.setItem(CLAVE, JSON.stringify(cliente));
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
            new Response(JSON.stringify({ mensaje: "Cuenta suspendida" }), { status: 403 }),
        ));

        montar();

        await waitFor(() => expect(textoSesion()).toBe("sin sesión"));
    });

    test("si el servidor está caído mantiene la sesión", async () => {
        localStorage.setItem(CLAVE, JSON.stringify(cliente));
        vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));

        montar();

        await waitFor(() => expect(screen.getByTestId("cargando").textContent).toBe("false"));
        expect(textoSesion()).toBe("Ana Rojas|Cliente|jwt-viejo");
    });

    test("descarta sesiones antiguas sin token o con datos dañados", () => {
        localStorage.setItem(CLAVE, JSON.stringify({ email: "ana@gmail.com", nombre: "Ana", rol: "Cliente" }));
        montar();
        expect(textoSesion()).toBe("sin sesión");
        cleanup();

        localStorage.setItem(CLAVE, "{dañado");
        montar();
        expect(textoSesion()).toBe("sin sesión");
    });

    test("el evento de sesión expirada cierra la sesión", () => {
        montar();
        fireEvent.click(screen.getByText("entrar"));

        act(() => {
            window.dispatchEvent(new Event(EVENTO_SESION_EXPIRADA));
        });

        expect(textoSesion()).toBe("sin sesión");
    });

    test("useAuth fuera del proveedor lanza un error claro", () => {
        const silenciar = vi.spyOn(console, "error").mockImplementation(() => {});

        expect(() => render(<EstadoSesion />)).toThrow("useAuth debe usarse dentro de <AuthProvider>");

        silenciar.mockRestore();
    });
});

describe("RutaProtegida", () => {
    const contexto = (parcial: Partial<AuthContextoTipo>): AuthContextoTipo => ({
        sesion: null,
        cargando: false,
        iniciarSesion: () => {},
        cerrarSesion: () => {},
        ...parcial,
    });

    const visitar = (ruta: string, valor: AuthContextoTipo) =>
        render(
            <AuthContext.Provider value={valor}>
                <MemoryRouter initialEntries={[ruta]}>
                    <Routes>
                        <Route path="/" element={<p>Página de inicio</p>} />
                        <Route path="/login" element={<p>Página de login</p>} />
                        <Route path="/mis-citas" element={<RutaProtegida><p>Mis citas</p></RutaProtegida>} />
                        <Route path="/admin" element={<RutaProtegida roles={["Administrador"]}><p>Panel admin</p></RutaProtegida>} />
                    </Routes>
                </MemoryRouter>
            </AuthContext.Provider>,
        );

    test("mientras verifica la sesión no muestra nada", () => {
        const { container } = visitar("/admin", contexto({ cargando: true }));

        expect(container.innerHTML).toBe("");
    });

    test("sin sesión redirige al login", () => {
        visitar("/mis-citas", contexto({}));

        expect(screen.getByText("Página de login")).toBeTruthy();
    });

    test("un cliente que entra a /admin vuelve al inicio", () => {
        visitar("/admin", contexto({ sesion: cliente }));

        expect(screen.getByText("Página de inicio")).toBeTruthy();
        expect(screen.queryByText("Panel admin")).toBeNull();
    });

    test("el administrador sí accede a /admin", () => {
        visitar("/admin", contexto({ sesion: { ...cliente, rol: "Administrador" } }));

        expect(screen.getByText("Panel admin")).toBeTruthy();
    });

    test("una ruta sin roles solo exige haber iniciado sesión", () => {
        visitar("/mis-citas", contexto({ sesion: cliente }));

        expect(screen.getByText("Mis citas")).toBeTruthy();
    });
});
