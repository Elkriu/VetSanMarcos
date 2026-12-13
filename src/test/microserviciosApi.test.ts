// @vitest-environment jsdom

import { test, expect, vi, beforeEach, afterEach } from "vitest";
import { obtenerProductoApi, crearProductoApi, actualizarProductoApi, eliminarProductoApi, type ProductoRequest } from "../datos/productos";
import { obtenerDisponibilidadApi, listarCitasApi, agendarCitaApi, reprogramarCitaApi, cancelarCitaApi } from "../datos/citas";
import { enviarMensajeApi, listarMensajesApi, alternarLeidoMensajeApi, eliminarMensajeApi } from "../datos/mensajes";
import { registrarBoletaApi, listarBoletasApi, buscarBoletaApi } from "../datos/boletas";
import { obtenerResumenDashboardApi } from "../datos/dashboard";

const producto: ProductoRequest = {
    nombre: "Collar reflectante",
    categoria: "Accesorios",
    mascota: "Perro",
    precio: 8990,
    stock: 10,
    emoji: "🦮",
    imagen: "/img/collar.png",
    descripcion: "Collar ajustable",
};

let fetchSimulado: ReturnType<typeof vi.fn>;

beforeEach(() => {
    fetchSimulado = vi.fn().mockImplementation(() => Promise.resolve(new Response("{}", { status: 200 })));
    vi.stubGlobal("fetch", fetchSimulado);
    localStorage.setItem("sesion_activa", JSON.stringify({ token: "t" }));
});

afterEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
});

const casos: [string, () => Promise<unknown>, string, string, boolean][] = [
    // nombre, llamada, ruta esperada, método, ¿lleva token?
    ["obtener producto", () => obtenerProductoApi(3), "/productos/3", "GET", false],
    ["crear producto", () => crearProductoApi(producto), "/productos", "POST", true],
    ["actualizar producto", () => actualizarProductoApi(3, producto), "/productos/3", "PUT", true],
    ["eliminar producto", () => eliminarProductoApi(3), "/productos/3", "DELETE", true],
    ["disponibilidad de horas", () => obtenerDisponibilidadApi("2026-12-20"), "/citas/disponibilidad?fecha=2026-12-20", "GET", false],
    ["listar citas", () => listarCitasApi(), "/citas", "GET", true],
    ["agendar cita", () => agendarCitaApi({ servicio: "Consulta General", tipoMascota: "Gato", fecha: "2026-12-20", hora: "10:00" }), "/citas", "POST", true],
    ["reprogramar cita", () => reprogramarCitaApi(8, { fecha: "2026-12-21", hora: "15:00" }), "/citas/8", "PUT", true],
    ["cancelar cita", () => cancelarCitaApi(8), "/citas/8", "DELETE", true],
    ["enviar mensaje de contacto", () => enviarMensajeApi({ nombre: "Ana", email: "ana@gmail.com", comentario: "Hola" }), "/mensajes", "POST", false],
    ["listar mensajes", () => listarMensajesApi(), "/mensajes", "GET", true],
    ["marcar mensaje leído", () => alternarLeidoMensajeApi(2), "/mensajes/2/leido", "PATCH", true],
    ["eliminar mensaje", () => eliminarMensajeApi(2), "/mensajes/2", "DELETE", true],
    ["registrar boleta", () => registrarBoletaApi({ tarjeta: "1111", items: [{ productoId: 1, cantidad: 2 }] }), "/boletas", "POST", true],
    ["listar boletas", () => listarBoletasApi(), "/boletas", "GET", true],
    ["buscar boleta (número entero)", () => buscarBoletaApi(12.7), "/boletas/12", "GET", true],
    ["resumen del dashboard", () => obtenerResumenDashboardApi(), "/dashboard/resumen", "GET", true],
];

test.each(casos)("%s → %s %s", async (_nombre, llamar, ruta, metodo, conToken) => {
    await llamar();

    const [url, opciones] = fetchSimulado.mock.calls[0];
    expect(url).toBe(`http://localhost:8080${ruta}`);
    expect(opciones.method ?? "GET").toBe(metodo);
    expect(opciones.headers.get("Authorization")).toBe(conToken ? "Bearer t" : null);
});

test("crear producto envía todos los campos del formulario", async () => {
    await crearProductoApi(producto);

    expect(JSON.parse(fetchSimulado.mock.calls[0][1].body)).toEqual(producto);
});
