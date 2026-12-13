// @vitest-environment jsdom

import { describe, test, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Boton from "../componentes/atomos/Boton";
import BotonCerrar from "../componentes/atomos/BotonCerrar";
import BotonEnlace from "../componentes/atomos/BotonEnlace";
import ImagenProducto from "../componentes/atomos/ImagenProducto";
import IndicadorStock from "../componentes/atomos/IndicadorStock";
import Input from "../componentes/atomos/Input";
import Insignia from "../componentes/atomos/Insignia";
import Select from "../componentes/atomos/Select";

afterEach(cleanup);

describe("Boton", () => {
    test("arma las clases de Bootstrap según sus propiedades", () => {
        render(<Boton texto="Pagar" variante="success" tamano="lg" bloque tipo="submit" />);
        const boton = screen.getByRole("button", { name: "Pagar" });

        expect(boton.className).toBe("btn btn-success btn-lg w-100");
        expect(boton.getAttribute("type")).toBe("submit");
    });
});

describe("BotonCerrar", () => {
    test("tiene etiqueta accesible y avisa al hacer clic", () => {
        const alHacerClic = vi.fn();
        render(<BotonCerrar alHacerClic={alHacerClic} etiqueta="Cerrar aviso" blanco pequeno />);
        const boton = screen.getByRole("button", { name: "Cerrar aviso" });

        fireEvent.click(boton);

        expect(alHacerClic).toHaveBeenCalledTimes(1);
        expect(boton.className).toBe("btn-close btn-close-white");
        expect(boton.style.fontSize).toBe("0.5rem");
    });

    test("por defecto usa la etiqueta Cerrar y el estilo normal", () => {
        render(<BotonCerrar alHacerClic={() => {}} />);

        expect(screen.getByRole("button", { name: "Cerrar" }).className).toBe("btn-close");
    });
});

describe("BotonEnlace", () => {
    test("es un enlace de React Router con estilo de botón", () => {
        render(
            <MemoryRouter>
                <BotonEnlace texto="Ver servicios" a="/servicios" variante="outline-primary" tamano="sm" bloque />
            </MemoryRouter>,
        );
        const enlace = screen.getByRole("link", { name: "Ver servicios" });

        expect(enlace.getAttribute("href")).toBe("/servicios");
        expect(enlace.className).toBe("btn btn-outline-primary btn-sm w-100");
    });
});

describe("ImagenProducto", () => {
    test("muestra la imagen y el emoji de la categoría", () => {
        render(<ImagenProducto src="/img/collar.png" alt="Collar" emoji="🦮" />);

        expect(screen.getByRole("img", { name: "Collar" })).toBeTruthy();
        expect(screen.getByTitle("Categoría").textContent).toBe("🦮");
    });

    test("si la imagen no carga, la reemplaza por el emoji", () => {
        render(<ImagenProducto src="/img/no-existe.png" alt="Collar" emoji="🦮" />);

        fireEvent.error(screen.getByRole("img", { name: "Collar" }));

        expect(screen.queryByRole("img", { name: "Collar" })).toBeNull();
        expect(screen.getByText("🦮")).toBeTruthy();
    });

    test("la miniatura del carrito no lleva emoji flotante", () => {
        render(<ImagenProducto src="/img/collar.png" alt="Collar" emoji="🦮" alto={80} />);

        expect(screen.queryByTitle("Categoría")).toBeNull();
    });
});

describe("IndicadorStock", () => {
    test.each([
        [0, "Agotado", "bg-danger"],
        [3, "¡Quedan 3!", "bg-warning"],
        [5, "¡Quedan 5!", "bg-warning"],
        [12, "12 disponibles", "bg-success"],
    ])("con stock %i muestra «%s»", (stock, texto, clase) => {
        render(<IndicadorStock stock={stock} />);

        expect(screen.getByText(texto).className).toContain(clase);
    });
});

describe("Input", () => {
    test("informa cada cambio con el nuevo valor", () => {
        const alCambiar = vi.fn();
        render(<Input id="correo" valor="" alCambiar={alCambiar} placeholder="Correo" />);

        fireEvent.change(screen.getByPlaceholderText("Correo"), { target: { value: "ana@gmail.com" } });

        expect(alCambiar).toHaveBeenCalledWith("ana@gmail.com");
    });

    test("marca el campo como válido o inválido", () => {
        const { rerender } = render(<Input id="x" valor="" alCambiar={() => {}} estado="invalido" />);
        expect(screen.getByRole("textbox").className).toBe("form-control is-invalid");

        rerender(<Input id="x" valor="" alCambiar={() => {}} estado="valido" />);
        expect(screen.getByRole("textbox").className).toBe("form-control is-valid");
    });
});

describe("Insignia y Select", () => {
    test("la insignia cambia de estilo según la variante", () => {
        render(<Insignia texto="Perro · Alimento" variante="light" />);

        expect(screen.getByText("Perro · Alimento").className).toContain("bg-light");
    });

    test("el select lista las opciones y avisa la elegida", () => {
        const alCambiar = vi.fn();
        render(<Select id="mascota" valor="Perro" alCambiar={alCambiar} opciones={["Perro", "Gato", "Ave"]} />);

        fireEvent.change(screen.getByRole("combobox"), { target: { value: "Gato" } });

        expect(screen.getAllByRole("option")).toHaveLength(3);
        expect(alCambiar).toHaveBeenCalledWith("Gato");
    });
});
