// @vitest-environment jsdom

import { test, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import CarritoProvider from "../contexto/CarritoProvider";
import { useCarrito } from "../contexto/useCarrito";

afterEach(() => {
    cleanup();
    localStorage.clear();
});

type AgregarConTope = (id: number, maximo?: number) => void;
type CambiarConTope = (id: number, cantidad: number, maximo?: number) => void;

// Componente de prueba que expone las acciones del carrito como botones
function PanelCarrito() {
    const { items, cantidadTotal, agregar, cambiarCantidad, quitar, vaciar } = useCarrito();
    return (
        <div>
            <p data-testid="total">{cantidadTotal}</p>
            <p data-testid="items">{JSON.stringify(items)}</p>
            <button onClick={() => agregar(1)}>agregar 1</button>
            <button onClick={() => (agregar as AgregarConTope)(1, 2)}>agregar 1 con tope 2</button>
            <button onClick={() => agregar(2)}>agregar 2</button>
            <button onClick={() => cambiarCantidad(1, 10)}>poner 10</button>
            <button onClick={() => (cambiarCantidad as CambiarConTope)(1, 10, 4)}>poner 10 con tope 4</button>
            <button onClick={() => cambiarCantidad(1, 0)}>poner 0</button>
            <button onClick={() => quitar(1)}>quitar 1</button>
            <button onClick={vaciar}>vaciar</button>
        </div>
    );
}

const montar = () =>
    render(
        <CarritoProvider>
            <PanelCarrito />
        </CarritoProvider>,
    );

const clic = (texto: string) => fireEvent.click(screen.getByText(texto));
const items = () => JSON.parse(screen.getByTestId("items").textContent ?? "[]");

test("agregar suma unidades y guarda el carrito en localStorage", () => {
    montar();

    clic("agregar 1");
    clic("agregar 1");
    clic("agregar 2");

    expect(items()).toEqual([{ id: 1, cantidad: 2 }, { id: 2, cantidad: 1 }]);
    expect(screen.getByTestId("total").textContent).toBe("3");
    expect(JSON.parse(localStorage.getItem("carrito_tienda") ?? "[]")).toHaveLength(2);
});

test("agregar no supera el stock máximo", () => {
    montar();

    clic("agregar 1 con tope 2");
    clic("agregar 1 con tope 2");
    clic("agregar 1 con tope 2");

    expect(items()).toEqual([{ id: 1, cantidad: 2 }]);
});

test("cambiarCantidad respeta el mínimo de 1 y el tope de stock", () => {
    montar();
    clic("agregar 1");

    clic("poner 10");
    expect(items()[0].cantidad).toBe(10);

    clic("poner 10 con tope 4");
    expect(items()[0].cantidad).toBe(4);

    clic("poner 0");
    expect(items()[0].cantidad).toBe(1);
});

test("quitar elimina un producto y vaciar deja el carrito en cero", () => {
    montar();
    clic("agregar 1");
    clic("agregar 2");

    clic("quitar 1");
    expect(items()).toEqual([{ id: 2, cantidad: 1 }]);

    clic("vaciar");
    expect(screen.getByTestId("total").textContent).toBe("0");
});

test("recupera el carrito guardado al recargar y tolera datos dañados", () => {
    localStorage.setItem("carrito_tienda", JSON.stringify([{ id: 5, cantidad: 3 }]));
    montar();
    expect(screen.getByTestId("total").textContent).toBe("3");
    cleanup();

    localStorage.setItem("carrito_tienda", "{dañado");
    montar();
    expect(screen.getByTestId("total").textContent).toBe("0");
});

test("useCarrito fuera del proveedor lanza un error claro", () => {
    const silenciar = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(() => render(<PanelCarrito />)).toThrow("useCarrito debe usarse dentro de <CarritoProvider>");

    silenciar.mockRestore();
});
