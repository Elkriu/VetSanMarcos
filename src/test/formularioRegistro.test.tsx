// @vitest-environment jsdom

import { test, expect, vi, beforeEach, afterEach } from "vitest";
import type { Mock } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import FormularioRegistro from "../componentes/organismos/FormularioRegistro";

let alerta: Mock<(mensaje?: string) => void>;
let alTerminar: Mock<() => void>;

beforeEach(() => {
    alerta = vi.fn<(mensaje?: string) => void>();
    alTerminar = vi.fn<() => void>();
    vi.stubGlobal("alert", alerta);
});

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

const responder = (status: number, cuerpo: unknown) => {
    const fetchSimulado = vi.fn().mockResolvedValue(new Response(JSON.stringify(cuerpo), { status }));
    vi.stubGlobal("fetch", fetchSimulado);
    return fetchSimulado;
};

const campo = (etiqueta: string) => screen.getByLabelText(etiqueta) as HTMLInputElement;

const completar = (datos: Partial<Record<"run" | "nombre" | "apellido" | "email" | "password", string>> = {}) => {
    const valores = { run: "123456789", nombre: "Ana", apellido: "Rojas Soto", email: "  ANA@gmail.com ", password: "Gato123!", ...datos };
    fireEvent.change(campo("RUN (sin puntos ni guion)"), { target: { value: valores.run } });
    fireEvent.change(campo("Nombre"), { target: { value: valores.nombre } });
    fireEvent.change(campo("Apellidos"), { target: { value: valores.apellido } });
    fireEvent.change(campo("Correo electrónico"), { target: { value: valores.email } });
    fireEvent.change(campo("Contraseña (4 a 10 caracteres)"), { target: { value: valores.password } });
    fireEvent.click(screen.getByRole("button", { name: "Registrarse" }));
};

test("con el formulario vacío muestra un error bajo cada campo", () => {
    const fetchSimulado = vi.fn();
    vi.stubGlobal("fetch", fetchSimulado);
    render(<FormularioRegistro alTerminar={alTerminar} />);

    fireEvent.click(screen.getByRole("button", { name: "Registrarse" }));

    expect(screen.getByText(/El RUN debe tener entre 8 y 9 caracteres/)).toBeTruthy();
    expect(screen.getByText("El nombre solo debe contener letras.")).toBeTruthy();
    expect(screen.getByText("El apellido solo debe contener letras.")).toBeTruthy();
    expect(screen.getByText(/Ingrese un correo válido/)).toBeTruthy();
    expect(screen.getByText(/La contraseña debe tener de 4 a 10 caracteres/)).toBeTruthy();
    expect(campo("Nombre").className).toContain("is-invalid");
    expect(fetchSimulado).not.toHaveBeenCalled();
});

test("marca en verde los campos correctos y en rojo solo el incorrecto", () => {
    vi.stubGlobal("fetch", vi.fn());
    render(<FormularioRegistro alTerminar={alTerminar} />);

    completar({ email: "ana@dominio.com" });

    expect(campo("Correo electrónico").className).toContain("is-invalid");
    expect(campo("Nombre").className).toContain("is-valid");
});

test("con datos válidos registra al cliente, limpia el formulario y avisa", async () => {
    const fetchSimulado = responder(201, { id: 9, run: "123456789", nombre: "Ana Rojas Soto", email: "ana@gmail.com", rol: "CLIENTE", suspendido: false, fechaCreacion: "" });
    render(<FormularioRegistro alTerminar={alTerminar} />);

    completar();

    await vi.waitFor(() => expect(alTerminar).toHaveBeenCalledTimes(1));
    expect(JSON.parse(fetchSimulado.mock.calls[0][1].body)).toEqual({
        run: "123456789",
        nombre: "Ana Rojas Soto",
        email: "ana@gmail.com",
        password: "Gato123!",
    });
    expect(alerta).toHaveBeenCalledWith("¡Registro exitoso! Ahora puedes iniciar sesión.");
    expect(campo("Nombre").value).toBe("");
});

test("si el RUN ya existe (409) muestra el error en el campo RUN", async () => {
    responder(409, { mensaje: "Ya existe una cuenta con ese RUN" });
    render(<FormularioRegistro alTerminar={alTerminar} />);

    completar();

    expect(await screen.findByText("Ya existe una cuenta con ese RUN")).toBeTruthy();
    expect(alTerminar).not.toHaveBeenCalled();
});

test("si el correo ya existe (409) muestra el error en el campo correo", async () => {
    responder(409, { mensaje: "El correo ya está registrado" });
    render(<FormularioRegistro alTerminar={alTerminar} />);

    completar();

    expect(await screen.findByText("El correo ya está registrado")).toBeTruthy();
    expect(campo("Correo electrónico").className).toContain("is-invalid");
});

test("muestra los errores por campo que devuelve la validación del backend", async () => {
    responder(400, { mensaje: "Datos inválidos", errores: { nombre: "El nombre es demasiado largo" } });
    render(<FormularioRegistro alTerminar={alTerminar} />);

    completar();

    expect(await screen.findByText("El nombre es demasiado largo")).toBeTruthy();
});

test("ante un error del servidor sin detalle muestra una alerta", async () => {
    responder(500, { mensaje: "Servicio de usuarios no disponible" });
    render(<FormularioRegistro alTerminar={alTerminar} />);

    completar();

    await vi.waitFor(() => expect(alerta).toHaveBeenCalledWith("Servicio de usuarios no disponible"));
});

test("ante una respuesta inesperada muestra un mensaje genérico", async () => {
    responder(201, {});
    render(<FormularioRegistro alTerminar={alTerminar} />);

    completar();

    await vi.waitFor(() => expect(alerta).toHaveBeenCalledWith("Ocurrió un error inesperado al registrar la cuenta."));
});
