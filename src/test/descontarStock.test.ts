// @vitest-environment jsdom

import { test, expect, vi, beforeEach, afterEach } from "vitest";
import { descontarStockApi } from "../datos/productos";

beforeEach(() => {
    localStorage.setItem("sesion_activa", JSON.stringify({ token: "token-de-prueba" }));
});

afterEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
});

test("descontarStockApi envía los productos comprados al microservicio de inventario", async () => {
    const fetchSimulado = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchSimulado);

    await descontarStockApi([{ productoId: 13, cantidad: 2 }]);

    const [url, opciones] = fetchSimulado.mock.calls[0];
    expect(url).toBe("http://localhost:8080/productos/descontar");
    expect(opciones.method).toBe("POST");
    expect(JSON.parse(opciones.body)).toEqual([{ productoId: 13, cantidad: 2 }]);
    expect(opciones.headers.get("Authorization")).toBe("Bearer token-de-prueba");
});
