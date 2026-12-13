// @vitest-environment jsdom

import { test, expect, vi, beforeEach, afterEach } from "vitest";
import type { Mock } from "vitest";
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react";
import SeccionInventario from "../componentes/organismos/SeccionInventario";
import { simularBackend, productosDePrueba, Respuesta , type Manejador } from "./utilidades/backendSimulado";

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
    vi.unstubAllGlobals();
});

const fila = (nombre: string) => screen.getByText(nombre).closest("tr") as HTMLElement;

const montar = async (rutas: Record<string, Manejador> = {}) => {
    const backend = simularBackend({ "GET /productos": () => productosDePrueba, ...rutas });
    render(<SeccionInventario />);
    await screen.findByText("Alimento Premium Perro");
    return backend;
};

const escribir = (etiqueta: string, valor: string) =>
    fireEvent.change(screen.getByLabelText(etiqueta), { target: { value: valor } });

test("resume los productos agotados y con stock bajo", async () => {
    await montar();

    expect(screen.getByText("1 agotado(s)")).toBeTruthy();
    expect(screen.getByText("1 con stock bajo")).toBeTruthy();
    expect(within(fila("Shampoo para gatos")).getByText("Agotado")).toBeTruthy();
});

test("ingresa unidades al stock y muestra la confirmación", async () => {
    const { peticiones } = await montar({
        "PATCH /productos/:id/stock": () => ({ ...productosDePrueba[0], stock: 13 }),
    });
    const entrada = within(fila("Alimento Premium Perro")).getByPlaceholderText("Cantidad") as HTMLInputElement;

    fireEvent.change(entrada, { target: { value: "5 unidades" } });
    expect(entrada.value).toBe("5");
    fireEvent.click(within(fila("Alimento Premium Perro")).getByRole("button", { name: "Ingresar" }));

    expect(await screen.findByText('Se ingresaron 5 unidad(es) de "Alimento Premium Perro".')).toBeTruthy();
    expect(peticiones.at(-1)?.query.get("stock")).toBe("13");
    expect(within(fila("Alimento Premium Perro")).getByText("13 disponibles")).toBeTruthy();
    expect(entrada.value).toBe("");
});

test("valida la cantidad antes de ingresar stock", async () => {
    const { peticiones } = await montar();
    const celda = fila("Pelota de goma");

    fireEvent.click(within(celda).getByRole("button", { name: "Ingresar" }));
    expect(within(celda).getByText("Ingrese una cantidad entera entre 1 y 999.")).toBeTruthy();

    fireEvent.change(within(celda).getByPlaceholderText("Cantidad"), { target: { value: "0" } });
    expect(within(celda).queryByText("Ingrese una cantidad entera entre 1 y 999.")).toBeNull();
    fireEvent.click(within(celda).getByRole("button", { name: "Ingresar" }));

    expect(within(celda).getByText("Ingrese una cantidad entera entre 1 y 999.")).toBeTruthy();
    expect(peticiones.some((p) => p.metodo === "PATCH")).toBe(false);
});

test("crea un producto nuevo validando sus datos", async () => {
    const { peticiones } = await montar({
        "POST /productos": (p) => ({ id: 9, ...(p.cuerpo as object) }),
    });

    fireEvent.click(screen.getByRole("button", { name: "+ Nuevo Producto" }));
    expect(screen.getByRole("heading", { name: "Agregar Nuevo Producto" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Guardar Producto" }));
    expect(screen.getByText("Completa el nombre y la descripción del producto.")).toBeTruthy();

    escribir("Nombre del producto", "Collar reflectante");
    escribir("Descripción", "Collar ajustable");
    fireEvent.click(screen.getByRole("button", { name: "Guardar Producto" }));
    expect(screen.getByText("El precio debe ser mayor a $0.")).toBeTruthy();

    escribir("Precio ($)", "$8.990");
    escribir("Categoría", "Accesorios");
    escribir("Mascota", "Gato");
    escribir("Emoji", " ");
    escribir("Ruta de imagen", "");
    fireEvent.click(screen.getByRole("button", { name: "Guardar Producto" }));

    expect(await screen.findByText('Producto "Collar reflectante" agregado al inventario.')).toBeTruthy();
    expect(peticiones.at(-1)?.cuerpo).toEqual({
        nombre: "Collar reflectante",
        categoria: "Accesorios",
        mascota: "Gato",
        precio: 8990,
        stock: 10,
        emoji: "🐾",
        imagen: "/img/productos/alimento-perro.webp",
        descripcion: "Collar ajustable",
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByText("Collar reflectante")).toBeTruthy();
});

test("edita un producto existente con sus datos precargados", async () => {
    const { peticiones } = await montar({
        "PUT /productos/:id": (p) => ({ id: 2, ...(p.cuerpo as object) }),
    });

    fireEvent.click(within(fila("Pelota de goma")).getByRole("button", { name: "Editar" }));
    expect((screen.getByLabelText("Nombre del producto") as HTMLInputElement).value).toBe("Pelota de goma");

    escribir("Precio ($)", "4590");
    escribir("Stock", "12");
    fireEvent.click(screen.getByRole("button", { name: "Guardar Producto" }));

    expect(await screen.findByText('Producto "Pelota de goma" actualizado correctamente.')).toBeTruthy();
    expect(peticiones.at(-1)).toMatchObject({ metodo: "PUT", ruta: "/productos/2" });
    expect(within(fila("Pelota de goma")).getByText("$4.590")).toBeTruthy();
});

test("muestra en el formulario el error que devuelve el backend", async () => {
    await montar({ "POST /productos": () => new Respuesta(403, { mensaje: "No tienes permisos para crear productos" }) });

    fireEvent.click(screen.getByRole("button", { name: "+ Nuevo Producto" }));
    escribir("Nombre del producto", "Collar");
    escribir("Descripción", "Ajustable");
    escribir("Precio ($)", "5000");
    fireEvent.click(screen.getByRole("button", { name: "Guardar Producto" }));

    expect(await screen.findByText("No tienes permisos para crear productos")).toBeTruthy();
    expect(screen.getByRole("dialog")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("dialog")).toBeNull();
});

test("elimina un producto solo si se confirma", async () => {
    const { peticiones } = await montar({ "DELETE /productos/:id": () => undefined });

    confirmar.mockReturnValueOnce(false);
    fireEvent.click(within(fila("Arena sanitaria")).getByRole("button", { name: "Eliminar" }));
    expect(peticiones.some((p) => p.metodo === "DELETE")).toBe(false);

    fireEvent.click(within(fila("Arena sanitaria")).getByRole("button", { name: "Eliminar" }));
    expect(await screen.findByText('Producto "Arena sanitaria" eliminado del catálogo.')).toBeTruthy();
    expect(screen.queryByText("Arena sanitaria")).toBeNull();
    expect(confirmar).toHaveBeenCalledWith('¿Estás seguro de eliminar "Arena sanitaria" de la tienda?');
});

test("avisa si falla la actualización de stock o la eliminación", async () => {
    await montar({
        "PATCH /productos/:id/stock": () => new Respuesta(500, { mensaje: "Error al actualizar stock" }),
        "DELETE /productos/:id": () => new Respuesta(409, { mensaje: "El producto tiene ventas asociadas" }),
    });

    fireEvent.change(within(fila("Pelota de goma")).getByPlaceholderText("Cantidad"), { target: { value: "2" } });
    fireEvent.click(within(fila("Pelota de goma")).getByRole("button", { name: "Ingresar" }));
    await vi.waitFor(() => expect(alerta).toHaveBeenCalledWith("Error al actualizar stock"));

    fireEvent.click(within(fila("Pelota de goma")).getByRole("button", { name: "Eliminar" }));
    await vi.waitFor(() => expect(alerta).toHaveBeenCalledWith("El producto tiene ventas asociadas"));
});

test("muestra el error de carga y el inventario vacío", async () => {
    simularBackend({ "GET /productos": () => new Respuesta(503, { mensaje: "Inventario no disponible" }) });
    render(<SeccionInventario />);
    expect(await screen.findByText("Inventario no disponible")).toBeTruthy();
    cleanup();

    simularBackend({ "GET /productos": () => [] });
    render(<SeccionInventario />);
    expect(await screen.findByText("No hay productos registrados en el inventario.")).toBeTruthy();
});
