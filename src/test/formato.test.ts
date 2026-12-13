import { test, expect } from "vitest";
import { formatoPeso, desglosarIva, soloDigitos, formatearTarjeta, formatearVencimiento } from "../utils/formato";

test("formatoPeso usa separador de miles chileno", () => {
    expect(formatoPeso(1500000)).toBe("$1.500.000");
    expect(formatoPeso(0)).toBe("$0");
});

test("desglosarIva separa neto e IVA del 19%", () => {
    expect(desglosarIva(11900)).toEqual({ neto: 10000, iva: 1900 });
});

test("soloDigitos elimina todo lo que no sea número", () => {
    expect(soloDigitos("12-ab 3")).toBe("123");
});

test("formatearTarjeta agrupa de a 4 y corta en 16 dígitos", () => {
    expect(formatearTarjeta("4111111111111111")).toBe("4111 1111 1111 1111");
    expect(formatearTarjeta("4111-1111-1111-1111-9999")).toBe("4111 1111 1111 1111");
});

test("formatearVencimiento agrega la barra después del mes", () => {
    expect(formatearVencimiento("1")).toBe("1");
    expect(formatearVencimiento("1230")).toBe("12/30");
    expect(formatearVencimiento("12/305")).toBe("12/30");
});
