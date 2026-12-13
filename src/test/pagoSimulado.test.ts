import { test, expect, vi, beforeEach, afterEach } from "vitest";
import { simularPago } from "../utils/pago";
import { simularPago as esperarCobro } from "../datos/pago";
import { PagoRechazadoError } from "../utils/excepciones";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

test("el banco simulado aprueba la tarjeta después de 1,5 segundos", async () => {
    const pago = simularPago("4111111111111111");

    vi.advanceTimersByTime(1500);

    await expect(pago).resolves.toBeUndefined();
});

test("el banco simulado rechaza las tarjetas que terminan en 0000", async () => {
    const pago = simularPago("4111111111110000");
    const verificacion = expect(pago).rejects.toBeInstanceOf(PagoRechazadoError);

    vi.advanceTimersByTime(1500);

    await verificacion;
});

test("la pausa del cobro termina sin error", async () => {
    const cobro = esperarCobro("4111111111111111");

    vi.advanceTimersByTime(1500);

    await expect(cobro).resolves.toBeUndefined();
});
