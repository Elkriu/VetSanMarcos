import { vi } from "vitest";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import App from "../../App";
import AuthProvider from "../../contexto/AuthProvider";
import CarritoProvider from "../../contexto/CarritoProvider";
import type { Rol, Sesion } from "../../datos/usuarios";
import type { Producto } from "../../datos/productos";

export interface Peticion {
    metodo: string;
    ruta: string;
    query: URLSearchParams;
    cuerpo: unknown;
    token: string | null;
}

export type Manejador = (peticion: Peticion) => unknown;

// Respuesta con un código HTTP distinto de 200
export class Respuesta {
    status: number;
    cuerpo: unknown;
    constructor(status: number, cuerpo?: unknown) {
        this.status = status;
        this.cuerpo = cuerpo;
    }
}

/**
 * Reemplaza fetch por un backend en memoria. Las claves son "MÉTODO /ruta"
 * (por ejemplo "GET /productos" o "DELETE /citas/:id").
 */
export function simularBackend(rutas: Record<string, Manejador>) {
    const peticiones: Peticion[] = [];

    const buscar = (metodo: string, ruta: string) => {
        for (const [clave, manejador] of Object.entries(rutas)) {
            const [m, patron] = clave.split(" ");
            if (m !== metodo) continue;
            const regex = new RegExp(`^${patron.replace(/:[a-z]+/gi, "[^/]+")}$`);
            if (regex.test(ruta)) return manejador;
        }
        return undefined;
    };

    const fetchSimulado = vi.fn(async (entrada: string, opciones: RequestInit = {}) => {
        const url = new URL(entrada);
        const peticion: Peticion = {
            metodo: opciones.method ?? "GET",
            ruta: url.pathname,
            query: url.searchParams,
            cuerpo: opciones.body ? JSON.parse(opciones.body as string) : undefined,
            token: new Headers(opciones.headers).get("Authorization"),
        };
        peticiones.push(peticion);

        const manejador = buscar(peticion.metodo, peticion.ruta);
        if (!manejador) {
            return new Response(JSON.stringify({ mensaje: `Ruta no simulada: ${peticion.metodo} ${peticion.ruta}` }), { status: 404 });
        }

        const resultado = manejador(peticion);
        if (resultado instanceof Respuesta) {
            return new Response(resultado.cuerpo === undefined ? null : JSON.stringify(resultado.cuerpo), { status: resultado.status });
        }
        if (resultado === undefined) return new Response(null, { status: 204 });
        return new Response(JSON.stringify(resultado), { status: 200 });
    });

    vi.stubGlobal("fetch", fetchSimulado);
    return { fetchSimulado, peticiones };
}

export const sesionDe = (rol: Rol, nombre = "Ana Rojas", email = "ana@gmail.com"): Sesion => ({
    email,
    nombre,
    rol,
    token: `token-${rol.toLowerCase()}`,
});

// Respuesta de /auth/login o /auth/renovar para una sesión
export const loginApi = (sesion: Sesion) => ({
    token: sesion.token,
    usuario: { id: 1, run: null, nombre: sesion.nombre, email: sesion.email, rol: sesion.rol.toUpperCase(), suspendido: false, fechaCreacion: "" },
});

export const productosDePrueba: Producto[] = [
    { id: 1, nombre: "Alimento Premium Perro", categoria: "Alimento", mascota: "Perro", precio: 24990, stock: 8, emoji: "🦴", imagen: "/img/a.png", descripcion: "Saco de 3 kg" },
    { id: 2, nombre: "Pelota de goma", categoria: "Juguetes", mascota: "Perro", precio: 3990, stock: 3, emoji: "🎾", imagen: "/img/b.png", descripcion: "Resistente" },
    { id: 3, nombre: "Shampoo para gatos", categoria: "Higiene", mascota: "Gato", precio: 6990, stock: 0, emoji: "🧴", imagen: "/img/c.png", descripcion: "Hipoalergénico" },
    { id: 4, nombre: "Arena sanitaria", categoria: "Higiene", mascota: "Gato", precio: 9990, stock: 20, emoji: "🐈", imagen: "/img/d.png", descripcion: "Aglomerante" },
];

interface OpcionesApp {
    sesion?: Sesion;
    carrito?: { id: number; cantidad: number }[];
}

/** Monta la aplicación completa en una ruta, con sesión y carrito opcionales. */
export function montarApp(ruta: string, { sesion, carrito }: OpcionesApp = {}) {
    if (sesion) localStorage.setItem("sesion_activa", JSON.stringify(sesion));
    if (carrito) localStorage.setItem("carrito_tienda", JSON.stringify(carrito));

    return render(
        <MemoryRouter initialEntries={[ruta]}>
            <AuthProvider>
                <CarritoProvider>
                    <App />
                </CarritoProvider>
            </AuthProvider>
        </MemoryRouter>,
    );
}
