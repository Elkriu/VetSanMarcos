// @vitest-environment jsdom

import { describe, test, expect, vi, beforeEach, afterEach } from "vitest";
import type { Mock } from "vitest";
import { screen, fireEvent, cleanup, waitFor, within } from "@testing-library/react";
import { simularBackend, montarApp, sesionDe, loginApi, productosDePrueba, Respuesta , type Manejador } from "./utilidades/backendSimulado";

// El banco simulado responde al instante para no esperar 1,5 s en cada prueba
vi.mock("../utils/pago", () => ({ simularPago: vi.fn().mockResolvedValue(undefined) }));

let alerta: Mock<(mensaje?: string) => void>;

beforeEach(() => {
    alerta = vi.fn<(mensaje?: string) => void>();
    vi.stubGlobal("alert", alerta);
});

afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.unstubAllGlobals();
});

const cliente = sesionDe("Cliente");

const backendTienda = (extra: Record<string, Manejador> = {}) =>
    simularBackend({
        "GET /productos": () => productosDePrueba,
        "POST /auth/renovar": () => loginApi(cliente),
        ...extra,
    });

const nombresVisibles = () => screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);

describe("Tienda", () => {
    test("carga el catálogo desde el microservicio de inventario", async () => {
        backendTienda();
        montarApp("/tienda");

        expect(screen.getByText("Cargando catálogo de productos...")).toBeTruthy();
        expect(await screen.findByText("Alimento Premium Perro")).toBeTruthy();
        expect(screen.getByText("4 producto(s) encontrado(s)")).toBeTruthy();
    });

    test("filtra por texto, categoría, mascota y precio máximo", async () => {
        backendTienda();
        montarApp("/tienda");
        await screen.findByText("Alimento Premium Perro");

        fireEvent.change(screen.getByLabelText("Buscar producto"), { target: { value: "PELOTA" } });
        expect(nombresVisibles()).toEqual(["Pelota de goma"]);

        fireEvent.click(screen.getByRole("button", { name: "Limpiar filtros" }));
        fireEvent.change(screen.getByLabelText("Categoría"), { target: { value: "Higiene" } });
        fireEvent.change(screen.getByLabelText("Mascota"), { target: { value: "Gato" } });
        fireEvent.change(screen.getByLabelText("Precio máximo"), { target: { value: "$8.000" } });
        expect(nombresVisibles()).toEqual(["Shampoo para gatos"]);

        fireEvent.change(screen.getByLabelText("Precio máximo"), { target: { value: "100" } });
        expect(screen.getByText("No se encontraron productos con esos filtros.")).toBeTruthy();
    });

    test("ordena por precio y, al buscar, prioriza donde aparece el texto", async () => {
        backendTienda();
        montarApp("/tienda");
        await screen.findByText("Alimento Premium Perro");

        fireEvent.change(screen.getByLabelText("Ordenar por"), { target: { value: "Menor precio" } });
        expect(nombresVisibles()[0]).toBe("Pelota de goma");

        fireEvent.change(screen.getByLabelText("Ordenar por"), { target: { value: "Mayor precio" } });
        expect(nombresVisibles()[0]).toBe("Alimento Premium Perro");

        fireEvent.change(screen.getByLabelText("Ordenar por"), { target: { value: "Relevancia" } });
        fireEvent.change(screen.getByLabelText("Buscar producto"), { target: { value: "a" } });
        expect(nombresVisibles()[0]).toBe("Alimento Premium Perro");
    });

    test("al añadir un producto actualiza el carrito y muestra la notificación", async () => {
        backendTienda();
        montarApp("/tienda");
        await screen.findByText("Alimento Premium Perro");

        fireEvent.click(screen.getAllByRole("button", { name: "🛒 Añadir al carrito" })[0]);

        expect(screen.getByRole("status").textContent).toContain("Alimento Premium Perro");
        expect(screen.getByRole("link", { name: /Carrito/ }).textContent).toBe("🛒 Carrito1");

        fireEvent.click(screen.getByRole("button", { name: "Cerrar notificación" }));
        expect(screen.queryByRole("status")).toBeNull();
    });

    test("la notificación desaparece sola a los 3 segundos", async () => {
        backendTienda();
        montarApp("/tienda");
        await screen.findByText("Alimento Premium Perro");

        fireEvent.click(screen.getAllByRole("button", { name: "🛒 Añadir al carrito" })[0]);

        await waitFor(() => expect(screen.queryByRole("status")).toBeNull(), { timeout: 3500 });
    });

    test("muestra el error si el inventario no responde", async () => {
        simularBackend({ "GET /productos": () => new Respuesta(503, { mensaje: "Inventario no disponible" }) });
        montarApp("/tienda");

        expect(await screen.findByText("Inventario no disponible")).toBeTruthy();
    });
});

describe("Carrito", () => {
    test("vacío invita a ir a la tienda", async () => {
        backendTienda();
        montarApp("/carrito");

        expect(await screen.findByText("Tu carrito está vacío.")).toBeTruthy();
        expect(screen.getByRole("link", { name: "Ir a la tienda" }).getAttribute("href")).toBe("/tienda");
    });

    test("calcula neto, IVA y total, y pide iniciar sesión para pagar", async () => {
        backendTienda();
        montarApp("/carrito", { carrito: [{ id: 1, cantidad: 1 }, { id: 2, cantidad: 2 }] });

        await screen.findByText("Pelota de goma");

        // 24.990 + 2 × 3.990 = 32.970 → neto 27.706 + IVA 5.264
        expect(screen.getByText("$32.970")).toBeTruthy();
        expect(screen.getByText("$27.706")).toBeTruthy();
        expect(screen.getByText("$5.264")).toBeTruthy();
        expect(screen.getByRole("link", { name: "Inicia sesión para pagar" }).getAttribute("href")).toBe("/login");
    });

    test("con sesión permite proceder al pago", async () => {
        backendTienda();
        montarApp("/carrito", { sesion: cliente, carrito: [{ id: 1, cantidad: 1 }] });

        expect((await screen.findByRole("link", { name: "Proceder al pago" })).getAttribute("href")).toBe("/pago");
    });

    test("cambia cantidades, quita productos y vacía el carrito", async () => {
        backendTienda();
        montarApp("/carrito", { carrito: [{ id: 1, cantidad: 1 }, { id: 2, cantidad: 1 }] });
        await screen.findByText("Pelota de goma");

        fireEvent.click(screen.getAllByRole("button", { name: "+" })[0]);
        expect(screen.getByText("$49.980")).toBeTruthy();

        fireEvent.click(screen.getAllByRole("button", { name: "Quitar" })[1]);
        expect(screen.queryByText("Pelota de goma")).toBeNull();

        fireEvent.click(screen.getByRole("button", { name: "Vaciar carrito" }));
        expect(screen.getByText("Tu carrito está vacío.")).toBeTruthy();
    });

    test("bloquea el pago si una cantidad supera el stock", async () => {
        backendTienda();
        montarApp("/carrito", { sesion: cliente, carrito: [{ id: 2, cantidad: 5 }] });

        expect((await screen.findByRole("alert")).textContent).toContain("Pelota de goma");
        expect((screen.getByRole("button", { name: "Proceder al pago" }) as HTMLButtonElement).disabled).toBe(true);
    });

    test("muestra el error si no se puede cargar el inventario", async () => {
        simularBackend({ "GET /productos": () => new Respuesta(500, { mensaje: "Error del inventario" }) });
        montarApp("/carrito", { carrito: [{ id: 1, cantidad: 1 }] });

        expect(await screen.findByText("Error del inventario")).toBeTruthy();
    });
});

describe("Pago y boleta", () => {
    const boleta = {
        numero: 15,
        fecha: "13-12-2026",
        clienteNombre: "Ana Rojas",
        clienteEmail: "ana@gmail.com",
        lineas: [{ productoId: 1, nombre: "Alimento Premium Perro", precio: 24990, cantidad: 1 }],
        neto: 21000,
        iva: 3990,
        total: 24990,
        tarjeta: "4242",
    };

    const pagar = async () => {
        fireEvent.change(await screen.findByLabelText("Nombre del titular"), { target: { value: "Ana Rojas" } });
        fireEvent.change(screen.getByLabelText("Número de tarjeta"), { target: { value: "4111111111114242" } });
        fireEvent.change(screen.getByLabelText("Vencimiento (MM/AA)"), { target: { value: "1230" } });
        fireEvent.change(screen.getByLabelText("CVV"), { target: { value: "123" } });
        fireEvent.click(screen.getByRole("button", { name: "Pagar $24.990" }));
    };

    test("sin sesión redirige al login", async () => {
        backendTienda();
        montarApp("/pago", { carrito: [{ id: 1, cantidad: 1 }] });

        expect(await screen.findByRole("heading", { name: "Iniciar Sesión" })).toBeTruthy();
    });

    test("con el carrito vacío vuelve al carrito", async () => {
        backendTienda();
        montarApp("/pago", { sesion: cliente });

        expect(await screen.findByText("Tu carrito está vacío.")).toBeTruthy();
    });

    test("avisa si un producto se quedó sin stock antes de pagar", async () => {
        backendTienda();
        montarApp("/pago", { sesion: cliente, carrito: [{ id: 3, cantidad: 1 }] });

        expect((await screen.findByRole("alert")).textContent).toContain("Shampoo para gatos");
    });

    test("compra completa: registra el pago, emite la boleta y vacía el carrito", async () => {
        const { peticiones } = backendTienda({
            "POST /pagos": () => ({ id: 1, estado: "APROBADO" }),
            "POST /boletas": () => boleta,
            "GET /boletas/:numero": () => boleta,
        });
        montarApp("/pago", { sesion: cliente, carrito: [{ id: 1, cantidad: 1 }] });

        expect(await screen.findByText("Comprador: Ana Rojas")).toBeTruthy();
        await pagar();

        expect(await screen.findByRole("heading", { name: "Boleta electrónica N° 15" })).toBeTruthy();
        expect(peticiones.find((p) => p.ruta === "/pagos")?.cuerpo).toEqual({ monto: 24990, tarjeta: "4242" });
        expect(peticiones.find((p) => p.ruta === "/boletas")?.cuerpo).toEqual({ tarjeta: "4242", items: [{ productoId: 1, cantidad: 1 }] });
        expect(localStorage.getItem("carrito_tienda")).toBe("[]");
        expect(screen.getByText("Pagado con tarjeta terminada en 4242. ¡Gracias por tu compra!")).toBeTruthy();
        expect(screen.getByRole("link", { name: "← Volver a mis compras" })).toBeTruthy();
    });

    test("si el servicio de pagos rechaza el cobro, avisa y no emite boleta", async () => {
        const { peticiones } = backendTienda({ "POST /pagos": () => new Respuesta(402, { mensaje: "Fondos insuficientes" }) });
        montarApp("/pago", { sesion: cliente, carrito: [{ id: 1, cantidad: 1 }] });

        await pagar();

        await waitFor(() => expect(alerta).toHaveBeenCalledWith("Fondos insuficientes"));
        expect(peticiones.some((p) => p.ruta === "/boletas")).toBe(false);
    });

    test("la boleta se puede imprimir y la ve también recepción", async () => {
        const recepcion = sesionDe("Recepcionista", "Camila Riquelme", "camila@sanmarcos.cl");
        simularBackend({ "POST /auth/renovar": () => loginApi(recepcion), "GET /boletas/:numero": () => boleta });
        const imprimir = vi.fn();
        vi.stubGlobal("print", imprimir);
        montarApp("/boleta/15", { sesion: recepcion });

        const tabla = await screen.findByRole("table");
        fireEvent.click(screen.getByRole("button", { name: "🖨️ Imprimir boleta" }));

        expect(within(tabla).getByText("Alimento Premium Perro")).toBeTruthy();
        expect(imprimir).toHaveBeenCalledTimes(1);
        expect(screen.queryByRole("link", { name: "← Volver a mis compras" })).toBeNull();
    });

    test("un cliente no puede ver la boleta de otra persona", async () => {
        const otro = sesionDe("Cliente", "Pedro Soto", "pedro@gmail.com");
        simularBackend({ "POST /auth/renovar": () => loginApi(otro), "GET /boletas/:numero": () => boleta });
        montarApp("/boleta/15", { sesion: otro });

        expect(await screen.findByText("Boleta no encontrada.")).toBeTruthy();
    });

    test("un número de boleta inválido o inexistente muestra el aviso", async () => {
        simularBackend({ "POST /auth/renovar": () => loginApi(cliente), "GET /boletas/:numero": () => new Respuesta(404, { mensaje: "No existe" }) });
        montarApp("/boleta/abc", { sesion: cliente });
        expect(await screen.findByText("Boleta no encontrada.")).toBeTruthy();
        cleanup();

        montarApp("/boleta/99", { sesion: cliente });
        expect(screen.getByText("Cargando boleta electrónica...")).toBeTruthy();
        expect(await screen.findByText("Boleta no encontrada.")).toBeTruthy();
    });
});
