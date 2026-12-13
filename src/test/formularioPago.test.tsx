// @vitest-environment jsdom

import { test, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, act } from "@testing-library/react";
import FormularioPago from "../componentes/organismos/FormularioPago";

afterEach(() => {
    cleanup();
    vi.useRealTimers();
});

const campo = (etiqueta: string) => screen.getByLabelText(etiqueta) as HTMLInputElement;
const escribir = (etiqueta: string, valor: string) => fireEvent.change(campo(etiqueta), { target: { value: valor } });

const completar = (numero: string) => {
    escribir("Nombre del titular", "Ana Rojas");
    escribir("Número de tarjeta", numero);
    escribir("Vencimiento (MM/AA)", "1230");
    escribir("CVV", "123");
};

test("el botón muestra el total a pagar", () => {
    render(<FormularioPago total={25980} alExito={() => {}} />);

    expect(screen.getByRole("button", { name: "Pagar $25.980" })).toBeTruthy();
});

test("da formato a la tarjeta, al vencimiento y limita el CVV mientras se escribe", () => {
    render(<FormularioPago total={1000} alExito={() => {}} />);

    escribir("Número de tarjeta", "4111111111111111");
    escribir("Vencimiento (MM/AA)", "1230");
    escribir("CVV", "12a34");

    expect(campo("Número de tarjeta").value).toBe("4111 1111 1111 1111");
    expect(campo("Vencimiento (MM/AA)").value).toBe("12/30");
    expect(campo("CVV").value).toBe("123");
});

test("no procesa el pago si hay datos inválidos", () => {
    const alExito = vi.fn();
    render(<FormularioPago total={1000} alExito={alExito} />);

    fireEvent.click(screen.getByRole("button", { name: "Pagar $1.000" }));

    expect(screen.getByText("El nombre del titular solo debe contener letras.")).toBeTruthy();
    expect(screen.getByText("El número de tarjeta debe tener 16 dígitos.")).toBeTruthy();
    expect(screen.getByText("Ingrese el vencimiento en formato MM/AA (ej: 08/28).")).toBeTruthy();
    expect(screen.getByText("El CVV debe tener 3 dígitos.")).toBeTruthy();
    expect(alExito).not.toHaveBeenCalled();
});

test("con datos válidos procesa el pago y entrega los últimos 4 dígitos", async () => {
    vi.useFakeTimers();
    const alExito = vi.fn();
    render(<FormularioPago total={1000} alExito={alExito} />);
    completar("4111111111114242");

    fireEvent.click(screen.getByRole("button", { name: "Pagar $1.000" }));
    expect(screen.getByRole("button", { name: "Procesando pago..." })).toBeTruthy();

    await act(async () => {
        await vi.advanceTimersByTimeAsync(1500);
    });

    expect(alExito).toHaveBeenCalledWith("4242");
    expect(screen.getByRole("button", { name: "Pagar $1.000" })).toBeTruthy();
});

test("si el banco rechaza la tarjeta muestra el aviso y no confirma la compra", async () => {
    vi.useFakeTimers();
    const alExito = vi.fn();
    render(<FormularioPago total={1000} alExito={alExito} />);
    completar("4111111111110000");

    fireEvent.click(screen.getByRole("button", { name: "Pagar $1.000" }));
    await act(async () => {
        await vi.advanceTimersByTimeAsync(1500);
    });

    expect(screen.getByRole("alert").textContent).toBe("Pago rechazado por el banco emisor. Intenta con otra tarjeta.");
    expect(alExito).not.toHaveBeenCalled();
});
