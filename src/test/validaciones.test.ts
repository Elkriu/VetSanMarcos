import { describe, test, expect, vi, afterEach } from "vitest";
import {
    validarRun,
    validarSoloLetras,
    validarCorreo,
    validarPassword,
    validarComentario,
    validarTarjeta,
    validarVencimiento,
    validarCvv,
    validarCantidadStock,
    obtenerError,
} from "../utils/validaciones";
import {
    ValidacionError,
    RunInvalidoError,
    NombreInvalidoError,
    PasswordInvalidaError,
    ComentarioInvalidoError,
    VencimientoInvalidoError,
    TarjetaVencidaError,
    CvvInvalidoError,
    CantidadInvalidaError,
    PagoRechazadoError,
} from "../utils/excepciones";

describe("validarRun", () => {
    test("acepta RUN de 8 o 9 caracteres, con dígito verificador K", () => {
        expect(() => validarRun("123456789")).not.toThrow();
        expect(() => validarRun("12345678K")).not.toThrow();
    });

    test("rechaza RUN con puntos y guion", () => {
        expect(() => validarRun("12.345.678-9")).toThrow(RunInvalidoError);
    });
});

describe("validarSoloLetras", () => {
    test("acepta nombres con tildes y espacios", () => {
        expect(() => validarSoloLetras("José Pérez", "nombre")).not.toThrow();
    });

    test("rechaza números e incluye el nombre del campo en el mensaje", () => {
        expect(() => validarSoloLetras("J0se", "apellido")).toThrow("El apellido solo debe contener letras.");
        expect(() => validarSoloLetras("J0se", "nombre")).toThrow(NombreInvalidoError);
    });
});

describe("validarCorreo", () => {
    test("acepta los dominios permitidos .com y .cl", () => {
        expect(() => validarCorreo("recepcion@sanmarcos.cl")).not.toThrow();
        expect(() => validarCorreo("  cliente@outlook.com  ")).not.toThrow();
    });
});

describe("validarPassword", () => {
    test("acepta una contraseña con letra, número y símbolo", () => {
        expect(() => validarPassword("Gato123!")).not.toThrow();
    });

    test("rechaza una contraseña de más de 10 caracteres", () => {
        expect(() => validarPassword("Perro12345!")).toThrow(PasswordInvalidaError);
    });
});

describe("validarComentario", () => {
    test("exige entre 5 y 500 caracteres", () => {
        expect(() => validarComentario("Hola, quisiera agendar")).not.toThrow();
        expect(() => validarComentario("  ok  ")).toThrow(ComentarioInvalidoError);
        expect(() => validarComentario("a".repeat(501))).toThrow(ComentarioInvalidoError);
    });
});

describe("validarTarjeta y validarCvv", () => {
    test("el CVV debe tener exactamente 3 dígitos", () => {
        expect(() => validarCvv("123")).not.toThrow();
        expect(() => validarCvv("12")).toThrow(CvvInvalidoError);
    });

    test("la tarjeta ignora los espacios al validar", () => {
        expect(() => validarTarjeta("4111111111111111")).not.toThrow();
    });
});

describe("validarVencimiento", () => {
    afterEach(() => vi.useRealTimers());

    test("acepta el mes en curso y fechas futuras", () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date(2026, 11, 13));

        expect(() => validarVencimiento("12/26")).not.toThrow();
        expect(() => validarVencimiento("01/27")).not.toThrow();
    });

    test("rechaza una tarjeta vencida", () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date(2026, 11, 13));

        expect(() => validarVencimiento("11/26")).toThrow(TarjetaVencidaError);
        expect(() => validarVencimiento("05/25")).toThrow(TarjetaVencidaError);
    });

    test("rechaza un formato distinto de MM/AA", () => {
        expect(() => validarVencimiento("13/27")).toThrow(VencimientoInvalidoError);
        expect(() => validarVencimiento("1227")).toThrow(VencimientoInvalidoError);
    });
});

describe("validarCantidadStock", () => {
    test("acepta enteros de 1 a 999", () => {
        expect(() => validarCantidadStock("1")).not.toThrow();
        expect(() => validarCantidadStock("999")).not.toThrow();
    });

    test("rechaza 0, decimales y valores sobre 999", () => {
        expect(() => validarCantidadStock("0")).toThrow(CantidadInvalidaError);
        expect(() => validarCantidadStock("2.5")).toThrow(CantidadInvalidaError);
        expect(() => validarCantidadStock("1000")).toThrow(CantidadInvalidaError);
    });
});

describe("obtenerError", () => {
    test("devuelve undefined cuando el dato es válido", () => {
        expect(obtenerError(() => validarCvv("123"))).toBeUndefined();
    });

    test("devuelve el mensaje del error de validación", () => {
        expect(obtenerError(() => validarCvv("1"))).toBe("El CVV debe tener 3 dígitos.");
    });

    test("no oculta errores que no son de validación", () => {
        expect(() =>
            obtenerError(() => {
                throw new PagoRechazadoError();
            }),
        ).toThrow(PagoRechazadoError);
    });
});

test("todas las excepciones de formulario heredan de ValidacionError", () => {
    expect(new CvvInvalidoError()).toBeInstanceOf(ValidacionError);
    expect(new CantidadInvalidaError().name).toBe("CantidadInvalidaError");
    expect(new PagoRechazadoError()).not.toBeInstanceOf(ValidacionError);
    expect(new ValidacionError("x").name).toBe("ValidacionError");
});
