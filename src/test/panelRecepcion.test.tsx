// @vitest-environment jsdom

import { test, expect, vi, beforeEach, afterEach } from "vitest";
import type { Mock } from "vitest";
import { screen, fireEvent, cleanup, within, waitFor } from "@testing-library/react";
import { simularBackend, montarApp, sesionDe, loginApi, productosDePrueba, Respuesta , type Manejador } from "./utilidades/backendSimulado";

const recepcion = sesionDe("Recepcionista", "Camila Riquelme", "camila@sanmarcos.cl");
let alerta: Mock<(mensaje?: string) => void>;
let confirmar: Mock<(mensaje?: string) => boolean>;

beforeEach(() => {
    alerta = vi.fn<(mensaje?: string) => void>();
    confirmar = vi.fn<(mensaje?: string) => boolean>(() => true);
    vi.stubGlobal("alert", alerta);
    vi.stubGlobal("confirm", confirmar);
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 13, 12, 0)); // 13-12-2026 12:00
});

afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

const citas = [
    { id: 1, nombreCliente: "Ana Rojas", emailCliente: "ana@gmail.com", servicio: "Vacunación", tipoMascota: "Gato", fecha: "2026-12-20", hora: "10:00" },
    { id: 2, nombreCliente: "", emailCliente: "", servicio: "Consulta General", tipoMascota: "", fecha: "2026-12-18", hora: "11:30" },
];

const mensajes = [
    { id: 1, nombre: "Luis Mora", email: "luis@gmail.com", comentario: "¿Atienden aves?", leido: false, fechaEnvio: "2026-12-12T15:30:00" },
    { id: 2, nombre: "María Paz", email: "maria@gmail.com", comentario: "Gracias por todo", leido: true, fechaEnvio: "2026-12-10T09:00:00" },
];

const usuarios = [
    { id: 1, run: null, nombre: "Administrador", email: "admin@sanmarcos.cl", rol: "ADMINISTRADOR", suspendido: false, fechaCreacion: "" },
    { id: 3, run: null, nombre: "", email: "pedro@gmail.com", rol: "CLIENTE", suspendido: true, fechaCreacion: "" },
];

const montar = (rutas: Record<string, Manejador> = {}) => {
    const backend = simularBackend({
        "POST /auth/renovar": () => loginApi(recepcion),
        "GET /usuarios": () => usuarios,
        "GET /mensajes": () => mensajes,
        "GET /citas": () => citas,
        "GET /citas/disponibilidad": () => ["15:00"],
        "GET /productos": () => productosDePrueba,
        ...rutas,
    });
    montarApp("/recepcion", { sesion: recepcion });
    return backend;
};

const filaDe = (texto: string) => screen.getByText(texto).closest("tr") as HTMLElement;
const elegir = (etiqueta: string, valor: string, ambito: Pick<typeof screen, "getByLabelText"> = screen) =>
    fireEvent.change(ambito.getByLabelText(etiqueta), { target: { value: valor } });
const horaHabilitada = (id: string) =>
    waitFor(() => expect((document.getElementById(id) as HTMLSelectElement).disabled).toBe(false));

test("muestra agenda, mensajes, inventario y el directorio de usuarios", async () => {
    montar();

    expect(await screen.findByText("Dueño: Ana Rojas")).toBeTruthy();
    expect(screen.getByText("Dueño: Cliente Web")).toBeTruthy();
    expect(await screen.findByText("¿Atienden aves?")).toBeTruthy();
    expect(within(filaDe("¿Atienden aves?")).getByText("Pendiente")).toBeTruthy();
    expect(within(filaDe("Gracias por todo")).getByText("Leído")).toBeTruthy();
    expect(screen.getByRole("link", { name: "luis@gmail.com" }).getAttribute("href")).toBe("mailto:luis@gmail.com");
    expect(await screen.findByText("Administrador (Protegido)")).toBeTruthy();
    expect(within(filaDe("pedro@gmail.com")).getByText("Sin nombre")).toBeTruthy();
    expect(await screen.findByText("Alimento Premium Perro")).toBeTruthy();
    expect(screen.getByText("©2009-2026 Veterinaria San Marcos - Módulo de Recepción.")).toBeTruthy();
});

test("registra una cita telefónica a nombre del cliente", async () => {
    const { peticiones } = montar({
        "POST /citas": (p) => ({ id: 9, ...(p.cuerpo as object) }),
    });
    await screen.findByText("Dueño: Ana Rojas");

    elegir("Nombre del Cliente", "  María Pérez ");
    elegir("Servicio", "Desparasitación");
    elegir("Tipo de Mascota", "Conejo");
    elegir("Fecha", "2026-12-21");
    await horaHabilitada("manual-hora");
    expect(screen.getAllByRole("option", { name: "15:00 hrs. (Ocupada)" })[0].hasAttribute("disabled")).toBe(true);
    elegir("Hora", "11:30");
    fireEvent.click(screen.getByRole("button", { name: "Registrar Cita" }));

    await waitFor(() => expect(alerta).toHaveBeenCalledWith("¡Cita registrada con éxito para María Pérez!"));
    expect(peticiones.find((p) => p.metodo === "POST" && p.ruta === "/citas")?.cuerpo).toEqual({
        nombreCliente: "María Pérez",
        emailCliente: "Agendamiento Manual (Recepción)",
        servicio: "Desparasitación",
        tipoMascota: "Conejo",
        fecha: "2026-12-21",
        hora: "11:30",
    });
    expect(screen.getByText("Dueño: María Pérez")).toBeTruthy();
    expect((screen.getByLabelText("Nombre del Cliente") as HTMLInputElement).value).toBe("");
});

test("no registra citas en horas que ya pasaron", async () => {
    const { peticiones } = montar({ "GET /citas/disponibilidad": () => [] });
    await screen.findByText("Dueño: Ana Rojas");

    elegir("Nombre del Cliente", "María");
    elegir("Servicio", "Vacunación");
    elegir("Tipo de Mascota", "Perro");
    elegir("Fecha", "2026-12-13");
    await horaHabilitada("manual-hora");
    elegir("Hora", "10:00");
    fireEvent.submit(screen.getByRole("button", { name: "Registrar Cita" }).closest("form")!);

    expect(alerta).toHaveBeenCalledWith("⚠️ No puedes programar una cita en una fecha u hora pasada.");
    expect(peticiones.some((p) => p.metodo === "POST" && p.ruta === "/citas")).toBe(false);
});

test("reprograma una cita sin bloquear su propia hora", async () => {
    const { peticiones } = montar({
        "GET /citas/disponibilidad": () => ["10:00", "15:00"],
        "PUT /citas/:id": () => ({ ...citas[0], fecha: "2026-12-20", hora: "17:15" }),
    });
    await screen.findByText("Dueño: Ana Rojas");

    fireEvent.click(within(filaDe("Dueño: Ana Rojas")).getByRole("button", { name: "Modificar" }));
    const modal = within(screen.getByRole("dialog"));
    expect(modal.getByText("Vacunación · Gato")).toBeTruthy();
    await horaHabilitada("mod-hora");
    expect(modal.getByRole("option", { name: "10:00 hrs. (Disponible)" })).toBeTruthy();
    expect(modal.getByRole("option", { name: "15:00 hrs. (Ocupada)" })).toBeTruthy();

    elegir("Hora", "17:15", modal);
    fireEvent.click(modal.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => expect(alerta).toHaveBeenCalledWith("¡Cita modificada con éxito desde Recepción!"));
    expect(peticiones.find((p) => p.metodo === "PUT")).toMatchObject({ ruta: "/citas/1", cuerpo: { fecha: "2026-12-20", hora: "17:15" } });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByText("17:15")).toBeTruthy();
});

test("al reprogramar rechaza fechas pasadas y muestra errores del backend", async () => {
    montar({ "PUT /citas/:id": () => new Respuesta(409, { mensaje: "La hora ya está tomada" }) });
    await screen.findByText("Dueño: Ana Rojas");

    fireEvent.click(within(filaDe("Dueño: Ana Rojas")).getByRole("button", { name: "Modificar" }));
    const modal = within(screen.getByRole("dialog"));
    elegir("Fecha", "2026-12-01", modal);
    fireEvent.submit(modal.getByRole("button", { name: "Guardar cambios" }).closest("form")!);
    expect(alerta).toHaveBeenCalledWith("⚠️ No puedes programar una cita en una fecha u hora pasada.");

    elegir("Fecha", "2026-12-22", modal);
    await horaHabilitada("mod-hora");
    elegir("Hora", "11:30", modal);
    fireEvent.click(modal.getByRole("button", { name: "Guardar cambios" }));
    await waitFor(() => expect(alerta).toHaveBeenCalledWith("La hora ya está tomada"));

    fireEvent.click(modal.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("dialog")).toBeNull();
});

test("cancela citas y administra los mensajes de contacto", async () => {
    const { peticiones } = montar({
        "DELETE /citas/:id": () => undefined,
        "PATCH /mensajes/:id/leido": () => ({ ...mensajes[0], leido: true }),
        "DELETE /mensajes/:id": () => undefined,
    });
    await screen.findByText("¿Atienden aves?");

    fireEvent.click(within(filaDe("Dueño: Ana Rojas")).getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(screen.queryByText("Dueño: Ana Rojas")).toBeNull());

    fireEvent.click(within(filaDe("¿Atienden aves?")).getByRole("button", { name: "Marcar leído" }));
    expect(await within(filaDe("¿Atienden aves?")).findByRole("button", { name: "No leído" })).toBeTruthy();

    confirmar.mockReturnValueOnce(false);
    fireEvent.click(within(filaDe("Gracias por todo")).getByRole("button", { name: "Eliminar" }));
    expect(peticiones.some((p) => p.metodo === "DELETE" && p.ruta.startsWith("/mensajes"))).toBe(false);

    fireEvent.click(within(filaDe("Gracias por todo")).getByRole("button", { name: "Eliminar" }));
    await waitFor(() => expect(screen.queryByText("Gracias por todo")).toBeNull());
    expect(confirmar).toHaveBeenLastCalledWith("¿Eliminar el mensaje de María Paz?");
});

test("avisa cuando las acciones sobre citas o mensajes fallan", async () => {
    montar({
        "POST /citas": () => new Respuesta(409, { mensaje: "Hora ocupada" }),
        "DELETE /citas/:id": () => new Respuesta(500, { mensaje: "No se pudo cancelar" }),
        "PATCH /mensajes/:id/leido": () => new Respuesta(500, { mensaje: "No se pudo marcar" }),
        "DELETE /mensajes/:id": () => new Respuesta(500, { mensaje: "No se pudo borrar" }),
    });
    await screen.findByText("¿Atienden aves?");

    fireEvent.click(within(filaDe("Dueño: Ana Rojas")).getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(alerta).toHaveBeenCalledWith("No se pudo cancelar"));
    fireEvent.click(within(filaDe("¿Atienden aves?")).getByRole("button", { name: "Marcar leído" }));
    await waitFor(() => expect(alerta).toHaveBeenCalledWith("No se pudo marcar"));
    fireEvent.click(within(filaDe("¿Atienden aves?")).getByRole("button", { name: "Eliminar" }));
    await waitFor(() => expect(alerta).toHaveBeenCalledWith("No se pudo borrar"));

    elegir("Nombre del Cliente", "María");
    elegir("Servicio", "Vacunación");
    elegir("Tipo de Mascota", "Perro");
    elegir("Fecha", "2026-12-21");
    await horaHabilitada("manual-hora");
    elegir("Hora", "11:30");
    fireEvent.click(screen.getByRole("button", { name: "Registrar Cita" }));
    await waitFor(() => expect(alerta).toHaveBeenCalledWith("Hora ocupada"));
});

test("muestra los errores de carga y las listas vacías", async () => {
    montar({
        "GET /usuarios": () => new Respuesta(503, { mensaje: "Usuarios no disponible" }),
        "GET /mensajes": () => [],
        "GET /citas": () => new Respuesta(503, { mensaje: "Citas no disponible" }),
    });

    expect(await screen.findByText("Usuarios no disponible")).toBeTruthy();
    expect(await screen.findByText("Citas no disponible")).toBeTruthy();
    expect(await screen.findByText("No hay mensajes de contacto nuevos.")).toBeTruthy();
});
