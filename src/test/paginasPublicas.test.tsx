// @vitest-environment jsdom

import { describe, test, expect, vi, beforeEach, afterEach } from "vitest";
import type { Mock } from "vitest";
import { screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { simularBackend, montarApp, sesionDe, loginApi, Respuesta } from "./utilidades/backendSimulado";

let alerta: Mock<(mensaje?: string) => void>;

beforeEach(() => {
    alerta = vi.fn<(mensaje?: string) => void>();
    vi.stubGlobal("alert", alerta);
});

afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

describe("Estructura general", () => {
    test("las páginas públicas tienen header, main y footer", () => {
        simularBackend({});
        montarApp("/");

        expect(screen.getByRole("banner")).toBeTruthy();
        expect(screen.getByRole("main")).toBeTruthy();
        expect(screen.getByRole("contentinfo")).toBeTruthy();
        expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("son familia");
        expect(screen.getByRole("link", { name: "Agendar Cita" }).getAttribute("href")).toBe("/agenda");
    });

    test("Nosotros presenta la historia y el equipo médico", () => {
        simularBackend({});
        montarApp("/nosotros");

        expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("cuidado y bienestar");
        expect(screen.getByText("Dra. Valentina San Martín")).toBeTruthy();
    });
});

describe("Novedades", () => {
    test("lista las noticias y cada una enlaza a su detalle", () => {
        simularBackend({});
        montarApp("/novedades");

        const enlaces = screen.getAllByRole("link", { name: "Leer más" });
        expect(enlaces.length).toBeGreaterThan(0);
        expect(enlaces[0].getAttribute("href")).toBe("/novedades/1");
    });

    test("el detalle muestra la noticia elegida", () => {
        simularBackend({});
        montarApp("/novedades/1");

        expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Importancia de la Vacunación Anual en Perros y Gatos");
        expect(screen.getByText("Publicado el 10 de Mayo, 2026")).toBeTruthy();
    });

    test("una noticia inexistente muestra un aviso", () => {
        simularBackend({});
        montarApp("/novedades/999");

        expect(screen.getByText("Artículo no encontrado.")).toBeTruthy();
    });
});

describe("Servicios", () => {
    test("arma la lista de interés con su total estimado", () => {
        simularBackend({});
        montarApp("/servicios");
        const botones = screen.getAllByRole("button", { name: "+ Añadir a mi lista" });

        fireEvent.click(botones[0]); // Consulta General $20.000
        fireEvent.click(botones[1]); // Vacunación $15.000

        expect(screen.getByText("$35.000")).toBeTruthy();
        expect(JSON.parse(localStorage.getItem("listaInteresVeterinaria") ?? "[]")).toHaveLength(2);
    });

    test("no permite repetir un servicio y se puede quitar de la lista", () => {
        simularBackend({});
        montarApp("/servicios");
        const primero = screen.getAllByRole("button", { name: "+ Añadir a mi lista" })[0];

        fireEvent.click(primero);
        fireEvent.click(primero);
        expect(alerta).toHaveBeenCalledWith("Este servicio ya está en tu lista.");

        fireEvent.click(screen.getByRole("button", { name: "Eliminar" }));
        expect(screen.getByText("Aún no has seleccionado servicios.")).toBeTruthy();
    });

    test("los servicios con precio a evaluar se indican en el total", () => {
        simularBackend({});
        montarApp("/servicios");
        const botones = screen.getAllByRole("button", { name: "+ Añadir a mi lista" });

        fireEvent.click(botones[2]); // Cirugía Menor: a evaluar
        expect(screen.getByText("A evaluar en consulta")).toBeTruthy();

        fireEvent.click(botones[0]);
        expect(screen.getByText("$20.000 (+ evaluaciones)")).toBeTruthy();
    });

    test("el detalle del servicio muestra su descripción o un aviso si no existe", () => {
        simularBackend({});
        montarApp("/servicios/1");
        expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Consulta General");
        expect(screen.getByRole("link", { name: "Agendar hora para este servicio" })).toBeTruthy();
        cleanup();

        montarApp("/servicios/999");
        expect(screen.getByText("Servicio no encontrado.")).toBeTruthy();
    });
});

describe("Login", () => {
    test("alterna entre iniciar sesión y crear cuenta", () => {
        simularBackend({});
        montarApp("/login");
        expect(screen.getByRole("heading", { name: "Iniciar Sesión" })).toBeTruthy();

        fireEvent.click(screen.getByRole("button", { name: "Regístrate aquí" }));
        expect(screen.getByRole("heading", { name: "Crear Cuenta" })).toBeTruthy();
        expect(screen.getByLabelText("RUN (sin puntos ni guion)")).toBeTruthy();

        fireEvent.click(screen.getByRole("button", { name: "Inicia sesión aquí" }));
        expect(screen.getByRole("heading", { name: "Iniciar Sesión" })).toBeTruthy();
    });

    test("al registrarse vuelve al formulario de inicio de sesión", async () => {
        simularBackend({ "POST /auth/registro": () => loginApi(sesionDe("Cliente")).usuario });
        montarApp("/login");
        fireEvent.click(screen.getByRole("button", { name: "Regístrate aquí" }));

        fireEvent.change(screen.getByLabelText("RUN (sin puntos ni guion)"), { target: { value: "123456789" } });
        fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "Ana" } });
        fireEvent.change(screen.getByLabelText("Apellidos"), { target: { value: "Rojas" } });
        fireEvent.change(screen.getByLabelText("Correo electrónico"), { target: { value: "ana@gmail.com" } });
        fireEvent.change(screen.getByLabelText("Contraseña (4 a 10 caracteres)"), { target: { value: "Gato123!" } });
        fireEvent.click(screen.getByRole("button", { name: "Registrarse" }));

        expect(await screen.findByRole("heading", { name: "Iniciar Sesión" })).toBeTruthy();
    });
});

describe("Contacto", () => {
    const escribir = (etiqueta: string, valor: string) =>
        fireEvent.change(screen.getByLabelText(etiqueta), { target: { value: valor } });

    test("tiene el mapa embebido y valida los campos antes de enviar", () => {
        const { peticiones } = simularBackend({});
        montarApp("/contacto");

        fireEvent.click(screen.getByRole("button", { name: "Enviar Mensaje" }));

        expect(screen.getByTitle("Mapa Ubicación").tagName).toBe("IFRAME");
        expect(screen.getByText("El nombre solo debe contener letras.")).toBeTruthy();
        expect(screen.getByText("El mensaje debe tener entre 5 y 500 caracteres.")).toBeTruthy();
        expect(screen.getByLabelText("Comentario o mensaje").className).toContain("is-invalid");
        expect(peticiones).toHaveLength(0);
    });

    test("el campo nombre descarta números y símbolos al escribir", () => {
        simularBackend({});
        montarApp("/contacto");

        escribir("Nombre", "Ana123 Rojas!");

        expect((screen.getByLabelText("Nombre") as HTMLInputElement).value).toBe("Ana Rojas");
    });

    test("envía el mensaje y muestra la confirmación por 4 segundos", async () => {
        const { peticiones } = simularBackend({ "POST /mensajes": () => ({ id: 1 }) });
        montarApp("/contacto");

        escribir("Nombre", "Ana Rojas");
        escribir("Correo electrónico", "ANA@gmail.com");
        escribir("Comentario o mensaje", "  ¿Atienden conejos?  ");
        fireEvent.click(screen.getByRole("button", { name: "Enviar Mensaje" }));

        expect(await screen.findByText("¡Mensaje enviado con éxito! Nos pondremos en contacto pronto.")).toBeTruthy();
        expect(peticiones[0].cuerpo).toEqual({ nombre: "Ana Rojas", email: "ana@gmail.com", comentario: "¿Atienden conejos?" });
        expect(peticiones[0].token).toBeNull();
        expect((screen.getByLabelText("Comentario o mensaje") as HTMLTextAreaElement).value).toBe("");

        await waitFor(() => expect(screen.queryByText(/Mensaje enviado con éxito/)).toBeNull(), { timeout: 4500 });
    });

    test("con sesión iniciada completa nombre y correo, y el correo queda bloqueado", async () => {
        const sesion = sesionDe("Cliente");
        simularBackend({ "POST /auth/renovar": () => loginApi(sesion) });
        montarApp("/contacto", { sesion });

        const correo = screen.getByLabelText("Correo electrónico") as HTMLInputElement;
        expect(correo.value).toBe("ana@gmail.com");
        expect(correo.readOnly).toBe(true);
        expect((screen.getByLabelText("Nombre") as HTMLInputElement).value).toBe("Ana Rojas");
    });

    test("muestra los errores por campo que devuelve el backend", async () => {
        simularBackend({ "POST /mensajes": () => new Respuesta(400, { mensaje: "Datos inválidos", errores: { comentario: "Contiene palabras no permitidas" } }) });
        montarApp("/contacto");

        escribir("Nombre", "Ana");
        escribir("Correo electrónico", "ana@gmail.com");
        escribir("Comentario o mensaje", "Mensaje de prueba");
        fireEvent.click(screen.getByRole("button", { name: "Enviar Mensaje" }));

        expect(await screen.findByText("Contiene palabras no permitidas")).toBeTruthy();
    });

    test("avisa si el servicio de contacto falla o responde algo inesperado", async () => {
        simularBackend({ "POST /mensajes": () => new Respuesta(503, { mensaje: "Servicio no disponible" }) });
        montarApp("/contacto");
        escribir("Nombre", "Ana");
        escribir("Correo electrónico", "ana@gmail.com");
        escribir("Comentario o mensaje", "Mensaje de prueba");
        fireEvent.click(screen.getByRole("button", { name: "Enviar Mensaje" }));
        await waitFor(() => expect(alerta).toHaveBeenCalledWith("Servicio no disponible"));
    });

    test("ignora una sesión guardada dañada y deja los campos editables", () => {
        simularBackend({});
        localStorage.setItem("sesion_activa", "{dañado");
        montarApp("/contacto");

        expect((screen.getByLabelText("Correo electrónico") as HTMLInputElement).readOnly).toBe(false);
    });
});
