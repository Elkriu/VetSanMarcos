// @vitest-environment jsdom

import { test, expect, vi, afterEach } from "vitest";
import { actualizarStockApi } from "../datos/productos";

afterEach(() => vi.unstubAllGlobals());

test("actualizarStockApi guarda el nuevo stock y devuelve el producto actualizado", async () => {
    const productoActualizado = { id: 1, nombre: "Alimento Premium Perro", stock: 13 };
    const fetchSimulado = vi.fn().mockResolvedValue(
        new Response(JSON.stringify(productoActualizado), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchSimulado);

    const producto = await actualizarStockApi(1, 13);

    const [url, opciones] = fetchSimulado.mock.calls[0];
    expect(url).toBe("http://localhost:8080/productos/1/stock?stock=13");
    expect(opciones.method).toBe("PATCH");
    expect(producto.stock).toBe(13);
});
