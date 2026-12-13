// @vitest-environment jsdom

import { test, expect, vi, beforeEach, afterEach } from "vitest";
import {
    iniciarSesionApi,
    registrarClienteApi,
    renovarSesionApi,
    listarUsuarios,
    crearUsuario,
    actualizarUsuario,
    alternarSuspension,
    eliminarUsuario,
} from "../datos/usuarios";

const usuarioApi = {
    id: 4,
    run: "123456789",
    nombre: "Ana Rojas",
    email: "ana@gmail.com",
    rol: "RECEPCIONISTA",
    suspendido: false,
    fechaCreacion: "2026-11-20T10:00:00",
};

let fetchSimulado: ReturnType<typeof vi.fn>;

const responder = (status: number, cuerpo?: unknown) =>
    fetchSimulado.mockResolvedValueOnce(
        new Response(cuerpo === undefined ? null : JSON.stringify(cuerpo), { status }),
    );

const llamada = (i = 0) => {
    const [url, opciones] = fetchSimulado.mock.calls[i];
    return {
        url,
        metodo: opciones.method ?? "GET",
        cuerpo: opciones.body ? JSON.parse(opciones.body) : undefined,
        token: opciones.headers.get("Authorization"),
    };
};

beforeEach(() => {
    fetchSimulado = vi.fn();
    vi.stubGlobal("fetch", fetchSimulado);
    localStorage.setItem("sesion_activa", JSON.stringify({ token: "t-admin" }));
});

afterEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
});

test("iniciarSesionApi arma la sesión y traduce el rol del backend", async () => {
    responder(200, { token: "jwt-nuevo", usuario: { ...usuarioApi, rol: "ADMINISTRADOR" } });

    const sesion = await iniciarSesionApi("ana@gmail.com", "Gato123!");

    expect(sesion).toEqual({ email: "ana@gmail.com", nombre: "Ana Rojas", rol: "Administrador", token: "jwt-nuevo" });
    expect(llamada()).toMatchObject({
        url: "http://localhost:8080/auth/login",
        metodo: "POST",
        cuerpo: { email: "ana@gmail.com", password: "Gato123!" },
        token: null,
    });
});

test("registrarClienteApi es público y devuelve el usuario creado", async () => {
    responder(201, { ...usuarioApi, rol: "CLIENTE" });

    const usuario = await registrarClienteApi({ run: "123456789", nombre: "Ana Rojas", email: "ana@gmail.com", password: "Gato123!" });

    expect(usuario.rol).toBe("Cliente");
    expect(llamada()).toMatchObject({ url: "http://localhost:8080/auth/registro", metodo: "POST", token: null });
});

test("renovarSesionApi usa el token actual para pedir uno nuevo", async () => {
    responder(200, { token: "jwt-renovado", usuario: usuarioApi });

    const sesion = await renovarSesionApi();

    expect(sesion.token).toBe("jwt-renovado");
    expect(llamada()).toMatchObject({ url: "http://localhost:8080/auth/renovar", metodo: "POST", token: "Bearer t-admin" });
});

test("listarUsuarios convierte cada usuario al formato del frontend", async () => {
    responder(200, [usuarioApi, { ...usuarioApi, id: 5, rol: "CLIENTE", suspendido: true }]);

    const usuarios = await listarUsuarios();

    expect(usuarios.map((u) => u.rol)).toEqual(["Recepcionista", "Cliente"]);
    expect(usuarios[1].suspendido).toBe(true);
    expect(usuarios[0]).not.toHaveProperty("fechaCreacion");
});

test("crearUsuario y actualizarUsuario envían el rol en mayúsculas", async () => {
    responder(201, usuarioApi);
    responder(200, usuarioApi);
    const datos = { nombre: "Ana Rojas", email: "ana@gmail.com", rol: "Recepcionista" as const };

    await crearUsuario(datos);
    await actualizarUsuario(4, datos);

    expect(llamada(0)).toMatchObject({ url: "http://localhost:8080/usuarios", metodo: "POST", cuerpo: { rol: "RECEPCIONISTA" } });
    expect(llamada(1)).toMatchObject({ url: "http://localhost:8080/usuarios/4", metodo: "PUT", cuerpo: { rol: "RECEPCIONISTA" } });
});

test("alternarSuspension y eliminarUsuario usan PATCH y DELETE", async () => {
    responder(200, { ...usuarioApi, suspendido: true });
    responder(204);

    const suspendido = await alternarSuspension(4);
    await eliminarUsuario(4);

    expect(suspendido.suspendido).toBe(true);
    expect(llamada(0)).toMatchObject({ url: "http://localhost:8080/usuarios/4/suspension", metodo: "PATCH" });
    expect(llamada(1)).toMatchObject({ url: "http://localhost:8080/usuarios/4", metodo: "DELETE" });
});
