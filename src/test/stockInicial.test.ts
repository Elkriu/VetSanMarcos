// @vitest-environment jsdom

import { test, expect, vi, afterEach } from "vitest";
import { listarProductosApi } from "../datos/productos";

afterEach(() => vi.unstubAllGlobals());

test("listarProductosApi obtiene el stock del catálogo sin requerir sesión", async () => {
    const catalogo = [{ id: 1, nombre: "Alimento Premium Perro", stock: 8 }];
    const fetchSimulado = vi.fn().mockResolvedValue(
        new Response(JSON.stringify(catalogo), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchSimulado);

    const productos = await listarProductosApi();

    const [, opciones] = fetchSimulado.mock.calls[0];
    expect(opciones.headers.get("Authorization")).toBeNull();
    expect(productos[0].stock).toBe(8);
});
