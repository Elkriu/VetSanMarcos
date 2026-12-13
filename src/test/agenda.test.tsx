// @vitest-environment jsdom

import { test, expect, vi, beforeEach, afterEach } from "vitest";
import type { Mock } from "vitest";
import { screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { simularBackend, montarApp, sesionDe, loginApi, Respuesta } from "./utilidades/backendSimulado";

const cliente = sesionDe("Cliente");
let alerta: Mock<(mensaje?: string) => void>;

beforeEach(() => {
    alerta = vi.fn<(mensaje?: string) => void>();
    vi.stubGlobal("alert", alerta);
    // Solo se congela el reloj: los temporizadores siguen funcionando
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 13, 12, 0)); // 13-12-2026 12:00
});

afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

const elegir = (etiqueta: string, valor: string) =>
    fireEvent.change(screen.getByLabelText(etiqueta), { target: { value: valor } });

const enviar = () => fireEvent.submit(document.getElementById("form-agenda")!);

test("sin sesión pide iniciar sesión para agendar", () => {
    simularBackend({});
    montarApp("/agenda");

    expect(screen.getByText("🔒 Inicia sesión para agendar")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Ir a Iniciar Sesión" }).getAttribute("href")).toBe("/login");
});

test("al elegir fecha consulta la disponibilidad y marca las horas ocupadas", async () => {
    const { peticiones } = simularBackend({
        "POST /auth/renovar": () => loginApi(cliente),
        "GET /citas/disponibilidad": () => ["15:00"],
    });
    montarApp("/agenda", { sesion: cliente });

    const hora = screen.getByLabelText("Horarios Disponibles") as HTMLSelectElement;
    expect(hora.disabled).toBe(true);

    elegir("Fecha de la Cita", "2026-12-20");

    await waitFor(() => expect(hora.disabled).toBe(false));
    expect(screen.getByRole("option", { name: "15:00 hrs. (Ocupada)" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("option", { name: "17:15 hrs. (Disponible)" }).hasAttribute("disabled")).toBe(false);
    expect(peticiones.find((p) => p.ruta === "/citas/disponibilidad")?.query.get("fecha")).toBe("2026-12-20");
});

test("reserva la cita y limpia el formulario", async () => {
    const { peticiones } = simularBackend({
        "POST /auth/renovar": () => loginApi(cliente),
        "GET /citas/disponibilidad": () => [],
        "POST /citas": () => ({ id: 10 }),
    });
    montarApp("/agenda", { sesion: cliente });

    elegir("Seleccione el Servicio", "Vacunación");
    elegir("Tipo de Mascota", "Gato");
    elegir("Fecha de la Cita", "2026-12-20");
    await waitFor(() => expect((screen.getByLabelText("Horarios Disponibles") as HTMLSelectElement).disabled).toBe(false));
    elegir("Horarios Disponibles", "10:00");
    enviar();

    expect(await screen.findByText('¡Cita para "Vacunación" (Gato) reservada con éxito el día 2026-12-20 a las 10:00!')).toBeTruthy();
    expect(peticiones.find((p) => p.ruta === "/citas")?.cuerpo).toEqual({ servicio: "Vacunación", tipoMascota: "Gato", fecha: "2026-12-20", hora: "10:00" });
    expect((screen.getByLabelText("Seleccione el Servicio") as HTMLSelectElement).value).toBe("");
});

test("no permite agendar en una fecha pasada", () => {
    const { peticiones } = simularBackend({ "POST /auth/renovar": () => loginApi(cliente), "GET /citas/disponibilidad": () => [] });
    montarApp("/agenda", { sesion: cliente });

    elegir("Fecha de la Cita", "2026-12-01");
    enviar();

    expect(alerta).toHaveBeenCalledWith("No se pueden agendar citas en fechas pasadas.");
    expect(peticiones.some((p) => p.ruta === "/citas")).toBe(false);
});

test("no permite elegir hoy una hora que ya pasó", async () => {
    simularBackend({ "POST /auth/renovar": () => loginApi(cliente), "GET /citas/disponibilidad": () => [] });
    montarApp("/agenda", { sesion: cliente });

    elegir("Fecha de la Cita", "2026-12-13");
    await waitFor(() => expect(screen.getByRole("option", { name: "10:00 hrs. (Pasada)" })).toBeTruthy());
    elegir("Horarios Disponibles", "10:00");
    enviar();

    expect(alerta).toHaveBeenCalledWith("No puedes seleccionar un horario que ya pasó el día de hoy.");
});

test("si la hora fue tomada por otra persona muestra el mensaje del backend", async () => {
    simularBackend({
        "POST /auth/renovar": () => loginApi(cliente),
        "GET /citas/disponibilidad": () => [],
        "POST /citas": () => new Respuesta(409, { mensaje: "La hora seleccionada ya no está disponible" }),
    });
    montarApp("/agenda", { sesion: cliente });

    elegir("Seleccione el Servicio", "Consulta General");
    elegir("Tipo de Mascota", "Perro");
    elegir("Fecha de la Cita", "2026-12-20");
    await waitFor(() => expect((screen.getByLabelText("Horarios Disponibles") as HTMLSelectElement).disabled).toBe(false));
    elegir("Horarios Disponibles", "15:00");
    enviar();

    await waitFor(() => expect(alerta).toHaveBeenCalledWith("La hora seleccionada ya no está disponible"));
});

test("si falla la consulta de disponibilidad deja todas las horas libres", async () => {
    simularBackend({
        "POST /auth/renovar": () => loginApi(cliente),
        "GET /citas/disponibilidad": () => new Respuesta(500, { mensaje: "Error" }),
    });
    montarApp("/agenda", { sesion: cliente });

    elegir("Fecha de la Cita", "2026-12-20");

    await waitFor(() => expect(screen.getByRole("option", { name: "15:00 hrs. (Disponible)" })).toBeTruthy());
});
