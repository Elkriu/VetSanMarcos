// @vitest-environment jsdom

import { test, expect, vi, beforeEach, afterEach } from "vitest";
import type { Mock } from "vitest";
import { screen, fireEvent, cleanup, within } from "@testing-library/react";
import { simularBackend, montarApp, sesionDe, loginApi, Respuesta , type Manejador } from "./utilidades/backendSimulado";

const cliente = sesionDe("Cliente");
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

const citas = [
    { id: 2, nombreCliente: "Ana", emailCliente: "ana@gmail.com", servicio: "Vacunación", tipoMascota: "Gato", fecha: "2026-12-22", hora: "10:00" },
    { id: 1, nombreCliente: "Ana", emailCliente: "ana@gmail.com", servicio: "Consulta General", tipoMascota: "", fecha: "2026-12-18", hora: "15:00" },
];

const boletas = [
    {
        numero: 15, fecha: "13-12-2026", clienteNombre: "Ana Rojas", clienteEmail: "ana@gmail.com",
        lineas: [{ nombre: "Pelota de goma", precio: 3990, cantidad: 2 }, { nombre: "Arena sanitaria", precio: 9990, cantidad: 1 }],
        neto: 15100, iva: 2870, total: 17970, tarjeta: "4242",
    },
];

const montar = (rutas: Record<string, Manejador> = {}) => {
    const backend = simularBackend({
        "POST /auth/renovar": () => loginApi(cliente),
        "GET /citas": () => citas,
        "GET /boletas": () => boletas,
        ...rutas,
    });
    montarApp("/mis-citas", { sesion: cliente });
    return backend;
};

test("muestra las citas ordenadas por fecha y el historial de compras", async () => {
    montar();

    await screen.findByText("Consulta General");
    const filas = screen.getAllByRole("row").map((r) => r.textContent ?? "");
    expect(filas.findIndex((t) => t.includes("Consulta General"))).toBeLessThan(filas.findIndex((t) => t.includes("Vacunación")));
    expect(screen.getByText("No especificada")).toBeTruthy();

    expect(await screen.findByText("2 × Pelota de goma, 1 × Arena sanitaria")).toBeTruthy();
    expect(screen.getByText("$17.970")).toBeTruthy();
    expect(screen.getByRole("link", { name: "🖨️ Ver / Reimprimir" }).getAttribute("href")).toBe("/boleta/15");
});

test("usa el diseño de panel del cliente, sin la barra pública", async () => {
    montar();
    await screen.findByText("Consulta General");

    expect(screen.queryByRole("banner")).toBeNull();
    expect(screen.getByRole("link", { name: "Agendar Nueva Cita" }).getAttribute("href")).toBe("/agenda");
    expect(screen.getByText("👤 Ana Rojas")).toBeTruthy();
});

test("cancela una cita solo si el cliente confirma", async () => {
    const { peticiones } = montar({ "DELETE /citas/:id": () => undefined });
    const fila = (await screen.findByText("Vacunación")).closest("tr") as HTMLElement;

    confirmar.mockReturnValueOnce(false);
    fireEvent.click(within(fila).getByRole("button", { name: "Cancelar" }));
    expect(peticiones.some((p) => p.metodo === "DELETE")).toBe(false);

    fireEvent.click(within(fila).getByRole("button", { name: "Cancelar" }));
    await vi.waitFor(() => expect(screen.queryByText("Vacunación")).toBeNull());
    expect(peticiones.at(-1)).toMatchObject({ metodo: "DELETE", ruta: "/citas/2" });
});

test("avisa si no se pudo cancelar la cita", async () => {
    montar({ "DELETE /citas/:id": () => new Respuesta(500, { mensaje: "Servicio de citas no disponible" }) });
    const fila = (await screen.findByText("Vacunación")).closest("tr") as HTMLElement;

    fireEvent.click(within(fila).getByRole("button", { name: "Cancelar" }));

    await vi.waitFor(() => expect(alerta).toHaveBeenCalledWith("Servicio de citas no disponible"));
});

test("informa cuando no hay citas ni compras", async () => {
    montar({ "GET /citas": () => [], "GET /boletas": () => [] });

    expect(await screen.findByText("No tienes citas médicas agendadas en este momento.")).toBeTruthy();
    expect(await screen.findByText("Aún no tienes compras registradas.")).toBeTruthy();
});

test("muestra los errores de carga de cada sección", async () => {
    montar({
        "GET /citas": () => new Respuesta(503, { mensaje: "Citas no disponible" }),
        "GET /boletas": () => new Respuesta(503, { mensaje: "Ventas no disponible" }),
    });

    expect(await screen.findByText("Citas no disponible")).toBeTruthy();
    expect(await screen.findByText("Ventas no disponible")).toBeTruthy();
});
