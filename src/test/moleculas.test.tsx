// @vitest-environment jsdom

import { describe, test, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import CampoFormulario from "../componentes/moleculas/CampoFormulario";
import CampoSelect from "../componentes/moleculas/CampoSelect";
import CardProducto from "../componentes/moleculas/CardProducto";
import CardServicio from "../componentes/moleculas/CardServicio";
import CardServicioDestacado from "../componentes/moleculas/CardServicioDestacado";
import ChipServicio from "../componentes/moleculas/ChipServicio";
import ControlCantidad from "../componentes/moleculas/ControlCantidad";
import EncabezadoPanel from "../componentes/moleculas/EncabezadoPanel";
import EncabezadoSeccion from "../componentes/moleculas/EncabezadoSeccion";
import Estadistica from "../componentes/moleculas/Estadistica";
import ImagenConEtiqueta from "../componentes/moleculas/ImagenConEtiqueta";
import ItemCarrito from "../componentes/moleculas/ItemCarrito";
import NotificacionCarrito from "../componentes/moleculas/NotificacionCarrito";
import TarjetaPanel from "../componentes/moleculas/TarjetaPanel";

afterEach(cleanup);

describe("CampoFormulario", () => {
    test("asocia la etiqueta al campo y muestra error y ayuda", () => {
        render(
            <CampoFormulario
                etiqueta="Correo electrónico"
                id="correo"
                tipo="email"
                valor="ana@"
                alCambiar={() => {}}
                estado="invalido"
                error="Ingrese un correo válido"
                ayuda="Usaremos este correo para tu boleta"
            />,
        );
        const campo = screen.getByLabelText("Correo electrónico");

        expect(campo.getAttribute("type")).toBe("email");
        expect(campo.className).toContain("is-invalid");
        expect(screen.getByText("Ingrese un correo válido").className).toBe("invalid-feedback");
        expect(screen.getByText("Usaremos este correo para tu boleta")).toBeTruthy();
    });

    test("sin error no muestra mensaje", () => {
        const { container } = render(<CampoFormulario etiqueta="Nombre" id="nombre" valor="" alCambiar={() => {}} />);

        expect(container.querySelector(".invalid-feedback")).toBeNull();
    });
});

describe("CampoSelect", () => {
    test("asocia la etiqueta al selector", () => {
        render(<CampoSelect etiqueta="Mascota" id="mascota" valor="Gato" alCambiar={() => {}} opciones={["Perro", "Gato"]} />);

        expect((screen.getByLabelText("Mascota") as HTMLSelectElement).value).toBe("Gato");
    });
});

describe("CardProducto", () => {
    const props = {
        nombre: "Collar reflectante",
        categoria: "Accesorios" as const,
        mascota: "Perro" as const,
        precio: 8990,
        emoji: "🦮",
        imagen: "/img/collar.png",
        descripcion: "Collar ajustable",
    };

    test("muestra precio formateado y permite añadir al carrito", () => {
        const alAnadir = vi.fn();
        render(<CardProducto {...props} stock={10} enCarrito={1} alAnadir={alAnadir} />);

        fireEvent.click(screen.getByRole("button", { name: "🛒 Añadir al carrito" }));

        expect(screen.getByText("$8.990")).toBeTruthy();
        expect(screen.getByText("Perro · Accesorios")).toBeTruthy();
        expect(alAnadir).toHaveBeenCalledTimes(1);
    });

    test("bloquea el botón cuando ya está todo el stock en el carrito", () => {
        render(<CardProducto {...props} stock={2} enCarrito={2} alAnadir={() => {}} />);

        expect((screen.getByRole("button", { name: "Máximo en carrito" }) as HTMLButtonElement).disabled).toBe(true);
    });

    test("indica cuando el producto está agotado", () => {
        render(<CardProducto {...props} stock={0} enCarrito={0} alAnadir={() => {}} />);

        expect((screen.getByRole("button", { name: "Sin stock" }) as HTMLButtonElement).disabled).toBe(true);
        expect(screen.getByText("Agotado")).toBeTruthy();
    });
});

describe("CardServicio y CardServicioDestacado", () => {
    test("enlaza al detalle del servicio y permite añadirlo a la lista", () => {
        const alAnadir = vi.fn();
        render(
            <MemoryRouter>
                <CardServicio id={7} nombre="Vacunación" categoria="Prevención" imagen="/img/vacuna.jpg" resumen="Plan anual" precio="$15.000" alAnadir={alAnadir} />
            </MemoryRouter>,
        );

        fireEvent.click(screen.getByRole("button", { name: "+ Añadir a mi lista" }));

        expect(alAnadir).toHaveBeenCalledTimes(1);
        expect(screen.getByRole("link", { name: "Ver Detalles" }).getAttribute("href")).toBe("/servicios/7");
        expect(screen.getByRole("heading", { name: "Vacunación" })).toBeTruthy();
    });

    test("el servicio destacado muestra su precio de referencia", () => {
        render(<CardServicioDestacado emoji="🩺" titulo="Consulta General" descripcion="Chequeo completo" precio="Desde $20.000" />);

        expect(screen.getByRole("heading", { name: "Consulta General" })).toBeTruthy();
        expect(screen.getByText("Desde $20.000")).toBeTruthy();
    });
});

describe("ChipServicio y ControlCantidad", () => {
    test("el chip se puede quitar con su botón Eliminar", () => {
        const alCerrar = vi.fn();
        render(<ChipServicio texto="Vacunación" alCerrar={alCerrar} />);

        fireEvent.click(screen.getByRole("button", { name: "Eliminar" }));

        expect(alCerrar).toHaveBeenCalledTimes(1);
    });

    test("el botón − resta uno y el + se bloquea al llegar al máximo", () => {
        const alCambiar = vi.fn();
        render(<ControlCantidad cantidad={3} maximo={3} alCambiar={alCambiar} />);

        fireEvent.click(screen.getByRole("button", { name: "−" }));

        expect(alCambiar).toHaveBeenCalledWith(2);
        expect((screen.getByRole("button", { name: "+" }) as HTMLButtonElement).disabled).toBe(true);
    });
});

describe("Encabezados y elementos informativos", () => {
    test("EncabezadoSeccion como h1 con insignia y texto destacado", () => {
        render(<EncabezadoSeccion insignia="Nuestra tienda" titulo="Todo para tu" destacado="mascota" descripcion="Productos de calidad" nivel="h1" />);

        expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Todo para tu mascota");
        expect(screen.getByText("Nuestra tienda")).toBeTruthy();
    });

    test("EncabezadoSeccion por defecto es h2 y sin insignia", () => {
        render(<EncabezadoSeccion titulo="Servicios" descripcion="Atención integral" />);

        expect(screen.getByRole("heading", { level: 2, name: "Servicios" })).toBeTruthy();
    });

    test("EncabezadoPanel, Estadistica e ImagenConEtiqueta muestran su contenido", () => {
        render(
            <>
                <EncabezadoPanel titulo="Panel de Recepción" descripcion="Gestión diaria" />
                <Estadistica valor="+25" etiqueta="Pacientes diarios" />
                <ImagenConEtiqueta src="/img/equipo.jpg" alt="Equipo clínico" etiqueta="Atendidos con amor" />
            </>,
        );

        expect(screen.getByRole("heading", { level: 1, name: "Panel de Recepción" })).toBeTruthy();
        expect(screen.getByText("Pacientes diarios")).toBeTruthy();
        expect(screen.getByRole("img", { name: "Equipo clínico" })).toBeTruthy();
        expect(screen.getByText("Atendidos con amor")).toBeTruthy();
    });

    test("TarjetaPanel muestra título y contenido; sin título omite el encabezado", () => {
        const { rerender } = render(
            <TarjetaPanel borde="success" titulo="Citas de hoy" derecha={<button>Nueva</button>}>
                <p>3 citas</p>
            </TarjetaPanel>,
        );
        expect(screen.getByRole("heading", { name: "Citas de hoy" })).toBeTruthy();
        expect(screen.getByRole("button", { name: "Nueva" })).toBeTruthy();

        rerender(<TarjetaPanel borde="dark"><p>Sin título</p></TarjetaPanel>);
        expect(screen.queryByRole("heading")).toBeNull();
    });
});

describe("ItemCarrito y NotificacionCarrito", () => {
    test("el ítem calcula el subtotal y permite quitarlo", () => {
        const alQuitar = vi.fn();
        render(
            <ItemCarrito nombre="Collar" precio={8990} emoji="🦮" imagen="/img/collar.png" cantidad={2} maximo={5} alCambiarCantidad={() => {}} alQuitar={alQuitar} />,
        );

        fireEvent.click(screen.getByRole("button", { name: "Quitar" }));

        expect(screen.getByText("$17.980")).toBeTruthy();
        expect(screen.getByText("$8.990 c/u · Stock: 5")).toBeTruthy();
        expect(alQuitar).toHaveBeenCalledTimes(1);
    });

    test("la notificación no aparece si no hay producto", () => {
        const { container } = render(
            <MemoryRouter>
                <NotificacionCarrito nombreProducto="" alCerrar={() => {}} />
            </MemoryRouter>,
        );

        expect(container.innerHTML).toBe("");
    });

    test("la notificación enlaza al carrito y se puede cerrar", () => {
        const alCerrar = vi.fn();
        render(
            <MemoryRouter>
                <NotificacionCarrito nombreProducto="Collar reflectante" alCerrar={alCerrar} />
            </MemoryRouter>,
        );

        fireEvent.click(screen.getByRole("button", { name: "Cerrar notificación" }));

        expect(screen.getByRole("status").textContent).toContain("Collar reflectante");
        expect(screen.getByRole("link", { name: "Ver carrito →" }).getAttribute("href")).toBe("/carrito");
        expect(alCerrar).toHaveBeenCalledTimes(1);
    });
});
