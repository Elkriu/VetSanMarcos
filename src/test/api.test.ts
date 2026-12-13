// @vitest-environment jsdom

import { describe, test, expect, vi, afterEach } from "vitest";
import { peticion, ApiError, API_GATEWAY, EVENTO_SESION_EXPIRADA } from "../utils/api";

const respuesta = (status: number, cuerpo?: unknown) =>
    new Response(cuerpo === undefined ? null : JSON.stringify(cuerpo), { status });

const simularFetch = (valor: Response) => {
    const fetchSimulado = vi.fn().mockResolvedValue(valor);
    vi.stubGlobal("fetch", fetchSimulado);
    return fetchSimulado;
};

const guardarToken = (token: string) =>
    localStorage.setItem("sesion_activa", JSON.stringify({ token }));

afterEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
});

describe("peticion: encabezados", () => {
    test("todas las peticiones apuntan al API Gateway", () => {
        expect(API_GATEWAY).toBe("http://localhost:8080");
    });

    test("agrega Content-Type solo cuando hay cuerpo", async () => {
        const fetchSimulado = simularFetch(respuesta(200, {}));

        await peticion("/a", {}, false);
        await peticion("/b", { method: "POST", body: "{}" }, false);

        expect(fetchSimulado.mock.calls[0][1].headers.get("Content-Type")).toBeNull();
        expect(fetchSimulado.mock.calls[1][1].headers.get("Content-Type")).toBe("application/json");
    });

    test("envía el token Bearer guardado en la sesión", async () => {
        guardarToken("abc123");
        const fetchSimulado = simularFetch(respuesta(200, {}));

        await peticion("/privado");

        expect(fetchSimulado.mock.calls[0][1].headers.get("Authorization")).toBe("Bearer abc123");
    });

    test("no envía token en endpoints públicos ni si la sesión guardada está dañada", async () => {
        guardarToken("abc123");
        const fetchSimulado = simularFetch(respuesta(200, {}));
        await peticion("/publico", {}, false);

        localStorage.setItem("sesion_activa", "{no es json");
        await peticion("/privado");

        expect(fetchSimulado.mock.calls[0][1].headers.get("Authorization")).toBeNull();
        expect(fetchSimulado.mock.calls[1][1].headers.get("Authorization")).toBeNull();
    });
});

describe("peticion: respuestas", () => {
    test("devuelve el JSON de una respuesta exitosa", async () => {
        simularFetch(respuesta(200, { id: 7 }));

        await expect(peticion("/x", {}, false)).resolves.toEqual({ id: 7 });
    });

    test("devuelve undefined en una respuesta 204 sin contenido", async () => {
        simularFetch(respuesta(204));

        await expect(peticion("/x", { method: "DELETE" }, false)).resolves.toBeUndefined();
    });

    test("convierte un error 400 en ApiError con los errores por campo", async () => {
        simularFetch(respuesta(400, { mensaje: "Datos inválidos", errores: { email: "Correo inválido" } }));

        const error = await peticion<never>("/x", {}, false).catch((e: ApiError) => e);

        expect(error).toBeInstanceOf(ApiError);
        expect(error.status).toBe(400);
        expect(error.message).toBe("Datos inválidos");
        expect(error.errores).toEqual({ email: "Correo inválido" });
    });

    test("usa un mensaje genérico si el error no trae cuerpo", async () => {
        simularFetch(new Response("error interno", { status: 500 }));

        await expect(peticion("/x", {}, false)).rejects.toThrow("Ocurrió un error inesperado.");
    });

    test("informa cuando el servidor no responde", async () => {
        vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));

        const error = await peticion<never>("/x", {}, false).catch((e: ApiError) => e);

        expect(error.status).toBe(0);
        expect(error.message).toBe("No se pudo conectar con el servidor. Intenta nuevamente.");
    });
});

describe("peticion: sesión expirada", () => {
    test("un 401 con token avisa que la sesión expiró", async () => {
        guardarToken("vencido");
        simularFetch(respuesta(401, { mensaje: "Token expirado" }));
        const alExpirar = vi.fn();
        window.addEventListener(EVENTO_SESION_EXPIRADA, alExpirar);

        await expect(peticion("/privado")).rejects.toThrow("Token expirado");

        expect(alExpirar).toHaveBeenCalledTimes(1);
        window.removeEventListener(EVENTO_SESION_EXPIRADA, alExpirar);
    });

    test("un 401 sin token (credenciales malas) no cierra ninguna sesión", async () => {
        simularFetch(respuesta(401, { mensaje: "Credenciales inválidas" }));
        const alExpirar = vi.fn();
        window.addEventListener(EVENTO_SESION_EXPIRADA, alExpirar);

        await expect(peticion("/auth/login", {}, false)).rejects.toThrow("Credenciales inválidas");

        expect(alExpirar).not.toHaveBeenCalled();
        window.removeEventListener(EVENTO_SESION_EXPIRADA, alExpirar);
    });
});
