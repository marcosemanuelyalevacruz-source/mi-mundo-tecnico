import { request, type IncomingHttpHeaders, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { DatabaseSync } from "node:sqlite";
import express from "express";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { crearApp, LIMITE_CUERPO_BYTES } from "../src/servidor/app.js";
import { abrirBaseDeDatos, RUTA_EN_MEMORIA } from "../src/baseDeDatos/conexion.js";
import { crearProyecto, listarProyectos } from "../src/baseDeDatos/proyectos.js";

/** Lo que devuelve el servidor, ya leído. */
interface Respuesta {
  estado: number;
  /** Cabeceras de la respuesta, con los nombres en minúsculas. */
  cabeceras: IncomingHttpHeaders;
  texto: string;
  /** El cuerpo como JSON, o `undefined` si no había cuerpo. */
  json: unknown;
}

/** Lo que se puede controlar de una petición. */
interface Peticion {
  metodo: string;
  ruta: string;
  /** Cuerpo ya convertido a texto. */
  cuerpo?: string;
  /**
   * `Content-Type` a enviar. Sin indicar: JSON si hay cuerpo y ninguno si no lo hay.
   * `null`: no enviar la cabecera aunque haya cuerpo.
   */
  tipo?: string | null;
  /** Otras cabeceras (por ejemplo `Host` u `Origin`). */
  cabeceras?: Record<string, string>;
}

/** Cuerpo JSON de un `POST` que crea un proyecto con `nombre`. */
function jsonDeNombre(nombre: string): string {
  return JSON.stringify({ nombre });
}

/** Nombre de `n` letras "a", para armar cuerpos de un tamaño exacto. */
function cuerpoDeTamano(bytes: number): string {
  const envoltura = jsonDeNombre("").length; // {"nombre":""}
  return jsonDeNombre("a".repeat(bytes - envoltura));
}

/** Envía una petición HTTP a `127.0.0.1:puerto` y lee la respuesta completa. */
function enviar(puerto: number, peticion: Peticion): Promise<Respuesta> {
  const { metodo, ruta, cuerpo, tipo, cabeceras = {} } = peticion;
  const tipoFinal = tipo === undefined ? (cuerpo === undefined ? null : "application/json") : tipo;

  const cabecerasFinales: Record<string, string> = { ...cabeceras };
  if (tipoFinal !== null) {
    cabecerasFinales["content-type"] = tipoFinal;
  }
  if (cuerpo !== undefined) {
    cabecerasFinales["content-length"] = String(Buffer.byteLength(cuerpo));
  }

  return new Promise((resolver, rechazar) => {
    const pedido = request(
      { host: "127.0.0.1", port: puerto, path: ruta, method: metodo, headers: cabecerasFinales },
      (respuesta) => {
        const pedazos: Buffer[] = [];
        respuesta.on("data", (pedazo: Buffer) => pedazos.push(pedazo));
        respuesta.on("end", () => {
          const texto = Buffer.concat(pedazos).toString("utf8");
          resolver({
            estado: respuesta.statusCode ?? 0,
            cabeceras: respuesta.headers,
            texto,
            json: texto === "" ? undefined : JSON.parse(texto),
          });
        });
      },
    );
    pedido.on("error", rechazar);
    pedido.end(cuerpo);
  });
}

/** Lee el código de error de una respuesta de error. */
function codigoDe(respuesta: Respuesta): unknown {
  return (respuesta.json as { error: { codigo: string } }).error.codigo;
}

/** Pone a escuchar un servidor en 127.0.0.1 con puerto libre y devuelve el servidor y su puerto. */
function escuchar(app: express.Express): Promise<{ servidor: Server; puerto: number }> {
  return new Promise((resolver) => {
    const servidor = app.listen(0, "127.0.0.1", () => {
      resolver({ servidor, puerto: (servidor.address() as AddressInfo).port });
    });
  });
}

/** Cierra un servidor y espera a que termine. */
function cerrar(servidor: Server): Promise<void> {
  return new Promise((resolver) => servidor.close(() => resolver()));
}

describe("crearApp", () => {
  let bd: DatabaseSync;
  let servidor: Server;
  let puerto: number;
  let registrarError: ReturnType<typeof vi.fn<(error: unknown) => void>>;

  /** Atajo: hace una petición a la app de prueba. */
  const pedir = (peticion: Peticion): Promise<Respuesta> => enviar(puerto, peticion);

  beforeEach(async () => {
    bd = abrirBaseDeDatos(RUTA_EN_MEMORIA);
    registrarError = vi.fn<(error: unknown) => void>();
    ({ servidor, puerto } = await escuchar(crearApp(bd, registrarError)));
  });

  afterEach(async () => {
    await cerrar(servidor);
    bd.close();
  });

  describe("flujo completo con los middleware reales", () => {
    it("crea, lista, renombra y elimina un proyecto", async () => {
      const creado = await pedir({ metodo: "POST", ruta: "/api/proyectos", cuerpo: jsonDeNombre("Mate") });
      expect(creado.estado).toBe(201);
      const { id } = creado.json as { id: number };

      const lista = await pedir({ metodo: "GET", ruta: "/api/proyectos" });
      expect((lista.json as Array<{ nombre: string }>).map((p) => p.nombre)).toEqual(["Mate"]);

      const renombrado = await pedir({
        metodo: "PATCH",
        ruta: `/api/proyectos/${id}`,
        cuerpo: jsonDeNombre("Matemática"),
      });
      expect(renombrado.estado).toBe(200);

      const eliminado = await pedir({
        metodo: "DELETE",
        ruta: `/api/proyectos/${id}`,
        cuerpo: JSON.stringify({ confirmacion: "Matemática" }),
      });
      expect(eliminado.estado).toBe(204);
      expect(listarProyectos(bd)).toEqual([]);
    });

    it("acepta Content-Type con parámetros y en mayúsculas", async () => {
      const tipos = ["application/json; charset=utf-8", "Application/JSON", "application/json ;charset=UTF-8"];
      for (const [indice, tipo] of tipos.entries()) {
        // Nombres distintos: dos que se limpian igual chocarían por la decisión 63.
        const respuesta = await pedir({
          metodo: "POST",
          ruta: "/api/proyectos",
          cuerpo: jsonDeNombre(`Proyecto ${indice}`),
          tipo,
        });
        expect(respuesta.estado, tipo).toBe(201);
      }
    });
  });

  describe("X-Powered-By desactivado", () => {
    it("control: una app de Express sin desactivarlo sí envía X-Powered-By (la prueba puede detectarlo)", async () => {
      const sinDesactivar = express();
      sinDesactivar.get("/", (_peticion, respuesta) => {
        respuesta.json({});
      });
      const { servidor: servidorControl, puerto: puertoControl } = await escuchar(sinDesactivar);

      const respuesta = await enviar(puertoControl, { metodo: "GET", ruta: "/" });
      await cerrar(servidorControl);

      expect(respuesta.cabeceras["x-powered-by"]).toBe("Express");
    });

    it.each([
      ["una respuesta correcta (GET /api/proyectos)", { metodo: "GET", ruta: "/api/proyectos" }],
      ["un 404", { metodo: "GET", ruta: "/no-existe" }],
      ["un 405", { metodo: "PUT", ruta: "/api/proyectos", cuerpo: "{}" }],
      ["un 400 (JSON roto)", { metodo: "POST", ruta: "/api/proyectos", cuerpo: "{" }],
      ["un 415", { metodo: "POST", ruta: "/api/proyectos", cuerpo: "x", tipo: "text/plain" }],
      ["un 403", { metodo: "GET", ruta: "/api/proyectos", cabeceras: { host: "evil.com" } }],
    ] satisfies Array<[string, Peticion]>)("no aparece en %s", async (_descripcion, peticion) => {
      const respuesta = await pedir(peticion);

      expect(respuesta.cabeceras).not.toHaveProperty("x-powered-by");
    });
  });

  describe("validación de Host (contra DNS rebinding)", () => {
    it.each([["127.0.0.1"], ["127.0.0.1:3000"], ["localhost"], ["localhost:3000"], ["LOCALHOST:8080"]])(
      "acepta Host: %s",
      async (host) => {
        const respuesta = await pedir({ metodo: "GET", ruta: "/api/proyectos", cabeceras: { host } });

        expect(respuesta.estado).toBe(200);
      },
    );

    it.each([
      ["evil.com"],
      ["evil.com:3000"],
      ["127.0.0.1.evil.com"],
      ["localhost.evil.com"],
      ["evil.com/127.0.0.1"],
      ["127.0.0.1:abc"],
      ["127.0.0.1:"],
      ["[::1]:3000"],
      ["192.168.1.10:3000"],
      ["0.0.0.0:3000"],
    ])("rechaza Host: %s con 403 HOST_NO_PERMITIDO", async (host) => {
      const respuesta = await pedir({ metodo: "GET", ruta: "/api/proyectos", cabeceras: { host } });

      expect(respuesta.estado).toBe(403);
      expect(codigoDe(respuesta)).toBe("HOST_NO_PERMITIDO");
    });

    it("se comprueba antes que todo lo demás: un Host ajeno da 403 aunque la dirección no exista", async () => {
      const respuesta = await pedir({ metodo: "GET", ruta: "/no-existe", cabeceras: { host: "evil.com" } });

      expect(respuesta.estado).toBe(403);
    });

    it("un POST con Host ajeno no crea nada", async () => {
      const respuesta = await pedir({
        metodo: "POST",
        ruta: "/api/proyectos",
        cuerpo: jsonDeNombre("Intruso"),
        cabeceras: { host: "evil.com" },
      });

      expect(respuesta.estado).toBe(403);
      expect(listarProyectos(bd)).toEqual([]);
    });
  });

  describe("Content-Type JSON obligatorio en POST, PATCH y DELETE", () => {
    it.each([
      ["text/plain"],
      ["application/x-www-form-urlencoded"],
      ["multipart/form-data; boundary=x"],
      ["application/jsonx"],
      ["application/json-patch+json"],
      ["text/json"],
    ])("rechaza POST con Content-Type %s: 415 y no crea nada", async (tipo) => {
      const respuesta = await pedir({ metodo: "POST", ruta: "/api/proyectos", cuerpo: jsonDeNombre("Hack"), tipo });

      expect(respuesta.estado).toBe(415);
      expect(codigoDe(respuesta)).toBe("TIPO_NO_SOPORTADO");
      expect(listarProyectos(bd)).toEqual([]);
    });

    it("rechaza un POST sin Content-Type aunque traiga cuerpo JSON (así llega un envío 'simple' de otro sitio)", async () => {
      const respuesta = await pedir({
        metodo: "POST",
        ruta: "/api/proyectos",
        cuerpo: jsonDeNombre("Hack"),
        tipo: null,
      });

      expect(respuesta.estado).toBe(415);
      expect(listarProyectos(bd)).toEqual([]);
    });

    it("rechaza un POST sin cuerpo y sin Content-Type", async () => {
      const respuesta = await pedir({ metodo: "POST", ruta: "/api/proyectos" });

      expect(respuesta.estado).toBe(415);
    });

    it("rechaza PATCH y DELETE con otro Content-Type, y el proyecto queda intacto", async () => {
      const { id } = crearProyecto(bd, "Mate");

      const patch = await pedir({
        metodo: "PATCH",
        ruta: `/api/proyectos/${id}`,
        cuerpo: jsonDeNombre("Otro"),
        tipo: "text/plain",
      });
      const borrar = await pedir({
        metodo: "DELETE",
        ruta: `/api/proyectos/${id}`,
        cuerpo: JSON.stringify({ confirmacion: "Mate" }),
        tipo: "text/plain",
      });

      expect([patch.estado, borrar.estado]).toEqual([415, 415]);
      expect(listarProyectos(bd).map((p) => p.nombre)).toEqual(["Mate"]);
    });

    it("no se exige en GET, que no lleva cuerpo", async () => {
      const respuesta = await pedir({ metodo: "GET", ruta: "/api/proyectos" });

      expect(respuesta.estado).toBe(200);
    });
  });

  describe("límite del cuerpo: 10 KB", () => {
    it("el límite es de 10 KB (10 240 bytes)", () => {
      expect(LIMITE_CUERPO_BYTES).toBe(10 * 1024);
    });

    it("un cuerpo de exactamente 10 KB pasa el límite (y la ruta lo rechaza por otro motivo: 400)", async () => {
      const cuerpo = cuerpoDeTamano(LIMITE_CUERPO_BYTES);
      expect(Buffer.byteLength(cuerpo)).toBe(LIMITE_CUERPO_BYTES);

      const respuesta = await pedir({ metodo: "POST", ruta: "/api/proyectos", cuerpo });

      expect(respuesta.estado).toBe(400);
      expect(codigoDe(respuesta)).toBe("DATOS_INVALIDOS");
    });

    it("un cuerpo de 10 KB más un byte da 413 CUERPO_MUY_GRANDE", async () => {
      const cuerpo = cuerpoDeTamano(LIMITE_CUERPO_BYTES + 1);
      expect(Buffer.byteLength(cuerpo)).toBe(LIMITE_CUERPO_BYTES + 1);

      const respuesta = await pedir({ metodo: "POST", ruta: "/api/proyectos", cuerpo });

      expect(respuesta.estado).toBe(413);
      expect(codigoDe(respuesta)).toBe("CUERPO_MUY_GRANDE");
    });

    it("un cuerpo enorme (1 MB) también da 413, y el servidor sigue atendiendo", async () => {
      const respuesta = await pedir({ metodo: "POST", ruta: "/api/proyectos", cuerpo: cuerpoDeTamano(1024 * 1024) });
      expect(respuesta.estado).toBe(413);

      const siguiente = await pedir({ metodo: "GET", ruta: "/api/proyectos" });
      expect(siguiente.estado).toBe(200);
      expect(listarProyectos(bd)).toEqual([]);
    });
  });

  describe("404: dirección que no existe", () => {
    it.each([["/"], ["/api"], ["/api/otra-cosa"], ["/api/proyectos/1/extra"], ["/index.html"]])(
      "GET %s da 404 RUTA_NO_ENCONTRADA con cuerpo JSON",
      async (ruta) => {
        const respuesta = await pedir({ metodo: "GET", ruta });

        expect(respuesta.estado).toBe(404);
        expect(codigoDe(respuesta)).toBe("RUTA_NO_ENCONTRADA");
        expect(respuesta.cabeceras["content-type"]).toMatch(/application\/json/);
      },
    );

    it("también da 404 en POST a una dirección que no existe", async () => {
      const respuesta = await pedir({ metodo: "POST", ruta: "/api/otra-cosa", cuerpo: "{}" });

      expect(respuesta.estado).toBe(404);
    });
  });

  describe("405: método no permitido", () => {
    it("PUT /api/proyectos da 405 con Allow: GET, POST", async () => {
      const respuesta = await pedir({ metodo: "PUT", ruta: "/api/proyectos", cuerpo: "{}" });

      expect(respuesta.estado).toBe(405);
      expect(respuesta.cabeceras["allow"]).toBe("GET, POST");
    });

    it("GET /api/proyectos/1 da 405 con Allow: PATCH, DELETE", async () => {
      const respuesta = await pedir({ metodo: "GET", ruta: "/api/proyectos/1" });

      expect(respuesta.estado).toBe(405);
      expect(respuesta.cabeceras["allow"]).toBe("PATCH, DELETE");
    });
  });

  describe("sin CORS", () => {
    const ORIGEN_AJENO = "https://sitio-ajeno.example";

    it("una respuesta a una petición con Origin ajeno no trae ninguna cabecera access-control-*", async () => {
      const respuesta = await pedir({ metodo: "GET", ruta: "/api/proyectos", cabeceras: { origin: ORIGEN_AJENO } });

      expect(respuesta.estado).toBe(200);
      const nombres = Object.keys(respuesta.cabeceras).filter((nombre) => nombre.startsWith("access-control-"));
      expect(nombres).toEqual([]);
    });

    it("la pregunta previa del navegador (preflight OPTIONS) no se autoriza: 405 y sin cabeceras CORS", async () => {
      const respuesta = await pedir({
        metodo: "OPTIONS",
        ruta: "/api/proyectos",
        cabeceras: {
          origin: ORIGEN_AJENO,
          "access-control-request-method": "DELETE",
          "access-control-request-headers": "content-type",
        },
      });

      expect(respuesta.estado).toBe(405);
      expect(Object.keys(respuesta.cabeceras).filter((n) => n.startsWith("access-control-"))).toEqual([]);
    });

    it("las respuestas de error tampoco traen cabeceras CORS", async () => {
      const respuestas = await Promise.all([
        pedir({ metodo: "GET", ruta: "/no-existe", cabeceras: { origin: ORIGEN_AJENO } }),
        pedir({ metodo: "POST", ruta: "/api/proyectos", cuerpo: "x", tipo: "text/plain", cabeceras: { origin: ORIGEN_AJENO } }),
        pedir({ metodo: "GET", ruta: "/api/proyectos", cabeceras: { host: "evil.com", origin: ORIGEN_AJENO } }),
      ]);

      for (const respuesta of respuestas) {
        expect(Object.keys(respuesta.cabeceras).filter((n) => n.startsWith("access-control-"))).toEqual([]);
      }
    });
  });

  describe("manejador de errores definitivo", () => {
    it("un JSON roto da 400 JSON_INVALIDO sin el detalle técnico del analizador", async () => {
      const respuesta = await pedir({ metodo: "POST", ruta: "/api/proyectos", cuerpo: '{"nombre": "Mate"' });

      expect(respuesta.estado).toBe(400);
      expect(codigoDe(respuesta)).toBe("JSON_INVALIDO");
      expect(respuesta.texto).not.toMatch(/Unexpected|position|SyntaxError/);
    });

    it("un error inesperado da 500 genérico, no filtra el detalle y se registra en el servidor", async () => {
      // La base falla con un mensaje que contiene una ruta interna.
      bd.exec(`
        CREATE TRIGGER falla_al_crear BEFORE INSERT ON proyecto
        BEGIN SELECT RAISE(ABORT, 'falló /home/ana/MiMundoTecnico/datos/mi-mundo.db'); END;
      `);

      const respuesta = await pedir({ metodo: "POST", ruta: "/api/proyectos", cuerpo: jsonDeNombre("Mate") });

      expect(respuesta.estado).toBe(500);
      expect(codigoDe(respuesta)).toBe("ERROR_INTERNO");
      expect(respuesta.texto).not.toContain("/home/ana");
      expect(registrarError).toHaveBeenCalledTimes(1);
      const registrado = registrarError.mock.calls[0]?.[0];
      expect(registrado).toBeInstanceOf(Error);
      expect((registrado as Error).message).toContain("/home/ana");
    });

    it("los errores esperados (4xx) no se registran como fallos del servidor", async () => {
      await pedir({ metodo: "GET", ruta: "/no-existe" });
      await pedir({ metodo: "POST", ruta: "/api/proyectos", cuerpo: jsonDeNombre("///") });
      await pedir({ metodo: "POST", ruta: "/api/proyectos", cuerpo: "x", tipo: "text/plain" });

      expect(registrarError).not.toHaveBeenCalled();
    });

    it("tras un 500 el servidor sigue atendiendo", async () => {
      bd.exec(`
        CREATE TRIGGER falla_al_crear BEFORE INSERT ON proyecto
        BEGIN SELECT RAISE(ABORT, 'error forzado'); END;
      `);
      await pedir({ metodo: "POST", ruta: "/api/proyectos", cuerpo: jsonDeNombre("Mate") });

      const respuesta = await pedir({ metodo: "GET", ruta: "/api/proyectos" });

      expect(respuesta.estado).toBe(200);
    });
  });
});
