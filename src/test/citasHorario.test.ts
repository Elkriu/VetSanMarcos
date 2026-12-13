import { test, expect, vi, beforeEach, afterEach } from "vitest";
import { hoyStr, horaYaPaso, opcionesHoras, ordenarPorFecha, type Cita } from "../datos/citas";

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 13, 12, 0)); // 13-12-2026 a las 12:00
});

afterEach(() => vi.useRealTimers());

test("hoyStr devuelve la fecha local en formato AAAA-MM-DD", () => {
    expect(hoyStr()).toBe("2026-12-13");
});

test("horaYaPaso solo considera pasadas las horas de hoy", () => {
    expect(horaYaPaso("2026-12-13", "11:30")).toBe(true);
    expect(horaYaPaso("2026-12-13", "12:00")).toBe(true);
    expect(horaYaPaso("2026-12-13", "15:00")).toBe(false);
    expect(horaYaPaso("2026-12-14", "10:00")).toBe(false);
});

test("opcionesHoras marca las horas pasadas y las ocupadas", () => {
    const opciones = opcionesHoras("2026-12-13", ["15:00"]);

    expect(opciones).toEqual([
        { hora: "10:00", texto: "10:00 hrs. (Pasada)", disabled: true },
        { hora: "11:30", texto: "11:30 hrs. (Pasada)", disabled: true },
        { hora: "15:00", texto: "15:00 hrs. (Ocupada)", disabled: true },
        { hora: "17:15", texto: "17:15 hrs. (Disponible)", disabled: false },
    ]);
});

test("opcionesHoras no muestra horas si no hay fecha elegida", () => {
    expect(opcionesHoras("", [])).toEqual([]);
});

test("ordenarPorFecha ordena por fecha y hora sin modificar la lista original", () => {
    const base = { nombreCliente: "Ana", emailCliente: "ana@gmail.com", servicio: "Consulta", tipoMascota: "Perro" };
    const citas: Cita[] = [
        { ...base, id: 1, fecha: "2026-12-20", hora: "15:00" },
        { ...base, id: 2, fecha: "2026-12-18", hora: "10:00" },
        { ...base, id: 3, fecha: "2026-12-20", hora: "10:00" },
    ];

    expect(ordenarPorFecha(citas).map((c) => c.id)).toEqual([2, 3, 1]);
    expect(citas.map((c) => c.id)).toEqual([1, 2, 3]);
});
