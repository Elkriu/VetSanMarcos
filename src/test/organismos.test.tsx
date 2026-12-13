// @vitest-environment jsdom

import { describe, test, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Modal from "../componentes/organismos/Modal";
import Footer from "../componentes/organismos/Footer";
import ListaIntereses from "../componentes/organismos/ListaIntereses";
import Navbar from "../componentes/organismos/Navbar";
import { AuthContext } from "../contexto/AuthContext";
import { CarritoContext } from "../contexto/CarritoContext";
import type { Rol } from "../datos/usuarios";

afterEach(cleanup);

describe("Modal", () => {
    test("cerrado no muestra nada", () => {
        const { container } = render(<Modal abierto={false} titulo="Editar" alCerrar={() => {}}><p>contenido</p></Modal>);

        expect(container.innerHTML).toBe("");
    });

    test("abierto muestra título y contenido; se cierra con la X o con el fondo", () => {
        const alCerrar = vi.fn();
        render(<Modal abierto titulo="Editar producto" alCerrar={alCerrar}><p>Formulario</p></Modal>);

        fireEvent.click(screen.getByText("Formulario"));
        expect(alCerrar).not.toHaveBeenCalled();

        fireEvent.click(screen.getByRole("button", { name: "Cerrar" }));
        fireEvent.click(screen.getByRole("dialog"));

        expect(screen.getByRole("heading", { name: "Editar producto" })).toBeTruthy();
        expect(alCerrar).toHaveBeenCalledTimes(2);
    });
});

describe("Footer", () => {
    test("es un footer semántico con los derechos de la clínica", () => {
        render(<Footer />);

        expect(screen.getByRole("contentinfo").textContent).toContain("Veterinaria San Marcos");
    });
});

describe("ListaIntereses", () => {
    test("sin servicios muestra el mensaje de lista vacía", () => {
        render(<MemoryRouter><ListaIntereses items={[]} textoTotal="$0" alEliminar={() => {}} /></MemoryRouter>);

        expect(screen.getByText("Aún no has seleccionado servicios.")).toBeTruthy();
    });

    test("con servicios muestra el total, permite quitar y agendar", () => {
        const alEliminar = vi.fn();
        render(
            <MemoryRouter>
                <ListaIntereses items={[{ id: 3, nombre: "Vacunación" }, { id: 4, nombre: "Peluquería" }]} textoTotal="$35.000" alEliminar={alEliminar} />
            </MemoryRouter>,
        );

        fireEvent.click(screen.getAllByRole("button", { name: "Eliminar" })[1]);

        expect(alEliminar).toHaveBeenCalledWith(4);
        expect(screen.getByText("$35.000")).toBeTruthy();
        expect(screen.getByRole("link", { name: "🗓️ Agendar" }).getAttribute("href")).toBe("/agenda");
    });
});

describe("Navbar", () => {
    const montar = (rol: Rol | null, cantidadTotal = 0, cerrarSesion = () => {}) =>
        render(
            <AuthContext.Provider
                value={{
                    sesion: rol ? { email: "ana@gmail.com", nombre: "Ana Rojas", rol, token: "t" } : null,
                    cargando: false,
                    iniciarSesion: () => {},
                    cerrarSesion,
                }}
            >
                <CarritoContext.Provider value={{ items: [], cantidadTotal, agregar: () => {}, cambiarCantidad: () => {}, quitar: () => {}, vaciar: () => {} }}>
                    <MemoryRouter initialEntries={["/tienda"]}>
                        <Navbar />
                    </MemoryRouter>
                </CarritoContext.Provider>
            </AuthContext.Provider>,
        );

    test("sin sesión ofrece iniciar sesión y marca la página activa", () => {
        montar(null);

        expect(screen.getByRole("link", { name: "Iniciar Sesión" }).getAttribute("href")).toBe("/login");
        expect(screen.getByRole("link", { name: "Tienda" }).className).toContain("active");
        expect(screen.getByRole("link", { name: "Inicio" }).className).not.toContain("active");
    });

    test.each([
        ["Administrador" as Rol, "Panel Admin", "/admin"],
        ["Recepcionista" as Rol, "Panel Recepción", "/recepcion"],
        ["Cliente" as Rol, "Mi Cuenta", "/mis-citas"],
    ])("con rol %s muestra el acceso «%s»", (rol, texto, ruta) => {
        montar(rol);

        expect(screen.getByRole("link", { name: texto }).getAttribute("href")).toBe(ruta);
        expect(screen.getByText("👤 Ana")).toBeTruthy();
    });

    test("el botón Salir cierra la sesión", () => {
        const cerrarSesion = vi.fn();
        montar("Cliente", 0, cerrarSesion);

        fireEvent.click(screen.getByRole("button", { name: "Salir" }));

        expect(cerrarSesion).toHaveBeenCalledTimes(1);
    });

    test("muestra la cantidad de productos del carrito", () => {
        montar(null, 4);

        expect(screen.getByRole("link", { name: /Carrito/ }).textContent).toBe("🛒 Carrito4");
    });

    test("el menú móvil se abre con el botón y se cierra al navegar", () => {
        montar(null);
        const boton = screen.getByRole("button", { name: "Mostrar menú" });

        fireEvent.click(boton);
        expect(boton.getAttribute("aria-expanded")).toBe("true");

        fireEvent.click(screen.getByRole("link", { name: "Servicios" }));
        expect(boton.getAttribute("aria-expanded")).toBe("false");

        fireEvent.click(boton);
        fireEvent.click(screen.getByRole("link", { name: /Carrito/ }));
        expect(boton.getAttribute("aria-expanded")).toBe("false");
    });
});
