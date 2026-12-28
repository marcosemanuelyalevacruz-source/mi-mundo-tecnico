import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { DatabaseSync } from "node:sqlite";
import express, { type NextFunction, type Request, type Response } from "express";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { abrirBaseDeDatos, RUTA_EN_MEMORIA } from "../src/baseDeDatos/conexion.js";
import { crearProyecto } from "../src/baseDeDatos/proyectos.js";
import { crearRutasProyectos } from "../src/servidor/rutas.js";
import { traducirError } from "../src/servidor/respuestas.js";

/** Lo que devuelve el servidor, ya leído. */
interface Respuesta {
  estado: number;
  texto: string;
  cabeceras: Headers;
  /** El cuerpo como JSON, o `undefined` si no había cuerpo. */
  json: unknown;
}

describe("rutas de proyectos (GET, POST, PATCH y DELETE /api/proyectos)", () => {
  let bd: DatabaseSync;
  let servidor: Server;
  let direccionBase: string;

  /**
   * Arma una app mínima solo para probar las rutas: lee el JSON, monta las rutas
   * y traduce los errores. La app real (con la seguridad) es `app.ts`, el paso siguiente.
   */
  function levantarServidor(): Promise<void> {
    const app = express();
    app.use(express.json());
    app.use("/api/proyectos", crearRutasProyectos(bd));
    app.use((error: unknown, _peticion: Request, respuesta: Response, _siguiente: NextFunction) => {
      const { estado, cuerpo } = traducirError(error);
      respuesta.status(estado).json(cuerpo);
    });

    return new Promise((resolver) => {
      servidor = app.listen(0, "127.0.0.1", () => {
        direccionBase = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
        resolver();
      });
    });
  }

  /** Hace una petición al servidor de prueba. `cuerpo` se envía como JSON (o tal cual si ya es texto). */
  async function pedir(metodo: string, ruta: string, cuerpo?: unknown): Promise<Respuesta> {
    const respuesta = await fetch(`${direccionBase}${ruta}`, {
      method: metodo,
      headers: cuerpo === undefined ? {} : { "Content-Type": "application/json" },
      body: cuerpo === undefined ? undefined : typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo),
    });
    const texto = await respuesta.text();
    return {
      estado: respuesta.status,
      texto,
      cabeceras: respuesta.headers,
      json: texto === "" ? undefined : JSON.parse(texto),
    };
  }

  /** Lee el código de error de una respuesta de error. */
  function codigoDe(respuesta: Respuesta): unknown {
    return (respuesta.json as { error: { codigo: string } }).error.codigo;
  }

  beforeEach(async () => {
    bd = abrirBaseDeDatos(RUTA_EN_MEMORIA);
    await levantarServidor();
  });

  afterEach(async () => {
    await new Promise<void>((resolver) => servidor.close(() => resolver()));
    bd.close();
  });

  describe("GET /api/proyectos", () => {
    it("devuelve 200 y una lista vacía si no hay proyectos", async () => {
      const respuesta = await pedir("GET", "/api/proyectos");

      expect(respuesta.estado).toBe(200);
      expect(respuesta.json).toEqual([]);
    });

    it("devuelve los proyectos ordenados, con id, nombre y kanban_modificado_en", async () => {
      crearProyecto(bd, "beta");
      crearProyecto(bd, "Alfa");

      const respuesta = await pedir("GET", "/api/proyectos");

      const lista = respuesta.json as Array<Record<string, unknown>>;
      expect(lista.map((p) => p["nombre"])).toEqual(["Alfa", "beta"]);
      expect(Object.keys(lista[0] ?? {}).sort()).toEqual(["id", "kanban_modificado_en", "nombre"]);
      expect(respuesta.texto).not.toContain("carpeta_fisica");
    });
  });

  describe("POST /api/proyectos", () => {
    it("crea el proyecto: 201, el proyecto en JSON y la cabecera Location", async () => {
      const respuesta = await pedir("POST", "/api/proyectos", { nombre: "Matemáticas" });

      expect(respuesta.estado).toBe(201);
      const proyecto = respuesta.json as Record<string, unknown>;
      expect(proyecto["nombre"]).toBe("Matemáticas");
      expect(proyecto["kanban_modificado_en"]).toMatch(/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/);
      expect(Object.keys(proyecto).sort()).toEqual(["id", "kanban_modificado_en", "nombre"]);
      expect(respuesta.cabeceras.get("Location")).toBe(`/api/proyectos/${String(proyecto["id"])}`);
    });

    it("el proyecto queda guardado y aparece en la lista", async () => {
      await pedir("POST", "/api/proyectos", { nombre: "Física" });

      const lista = (await pedir("GET", "/api/proyectos")).json as Array<Record<string, unknown>>;
      expect(lista.map((p) => p["nombre"])).toEqual(["Física"]);
    });

    it("no devuelve la carpeta física ni la raíz, que son internas", async () => {
      const respuesta = await pedir("POST", "/api/proyectos", { nombre: "Mate" });

      expect(respuesta.texto).not.toMatch(/carpeta|mate-\d/i);
    });

    it("rechaza un nombre equivalente al de otro proyecto con 409", async () => {
      await pedir("POST", "/api/proyectos", { nombre: "Mi Proyecto" });

      const respuesta = await pedir("POST", "/api/proyectos", { nombre: "mi-proyecto" });

      expect(respuesta.estado).toBe(409);
      expect(codigoDe(respuesta)).toBe("NOMBRE_REPETIDO");
    });

    it.each([
      ["un nombre sin letras ni números", { nombre: "///" }, "NOMBRE_INVALIDO"],
      ["un nombre de 101 caracteres", { nombre: "a".repeat(101) }, "DATOS_INVALIDOS"],
      ["un nombre vacío", { nombre: "" }, "NOMBRE_INVALIDO"],
      ["un nombre que no es texto", { nombre: 123 }, "CAMPO_INVALIDO"],
      ["un cuerpo sin el campo nombre", {}, "CAMPO_INVALIDO"],
      ["un cuerpo que es una lista", ["Mate"], "CUERPO_INVALIDO"],
    ])("rechaza %s con 400", async (_descripcion, cuerpo, codigo) => {
      const respuesta = await pedir("POST", "/api/proyectos", cuerpo);

      expect(respuesta.estado).toBe(400);
      expect(codigoDe(respuesta)).toBe(codigo);
    });

    it("rechaza un JSON roto con 400 JSON_INVALIDO", async () => {
      const respuesta = await pedir("POST", "/api/proyectos", '{"nombre": "Mate"');

      expect(respuesta.estado).toBe(400);
      expect(codigoDe(respuesta)).toBe("JSON_INVALIDO");
    });

    it("rechaza una petición sin cuerpo con 400 CUERPO_INVALIDO", async () => {
      const respuesta = await pedir("POST", "/api/proyectos");

      expect(respuesta.estado).toBe(400);
      expect(codigoDe(respuesta)).toBe("CUERPO_INVALIDO");
    });

    it("tras un rechazo no queda ningún proyecto guardado", async () => {
      await pedir("POST", "/api/proyectos", { nombre: "///" });

      expect((await pedir("GET", "/api/proyectos")).json).toEqual([]);
    });
  });

  describe("PATCH /api/proyectos/:id", () => {
    it("renombra: 200 y el proyecto con el nombre nuevo", async () => {
      const { id } = crearProyecto(bd, "Viejo");

      const respuesta = await pedir("PATCH", `/api/proyectos/${id}`, { nombre: "Nuevo" });

      expect(respuesta.estado).toBe(200);
      expect(respuesta.json).toMatchObject({ id, nombre: "Nuevo" });
    });

    it("cambia también la carpeta raíz y no toca carpeta_fisica (decisión 30)", async () => {
      const { id, carpetaFisica } = crearProyecto(bd, "Viejo");

      await pedir("PATCH", `/api/proyectos/${id}`, { nombre: "Nuevo" });

      const raiz = bd.prepare("SELECT nombre FROM carpeta WHERE proyecto_id = ? AND carpeta_padre_id IS NULL").get(id);
      const proyecto = bd.prepare("SELECT carpeta_fisica FROM proyecto WHERE id = ?").get(id);
      expect(raiz?.["nombre"]).toBe("Nuevo");
      expect(proyecto?.["carpeta_fisica"]).toBe(carpetaFisica);
    });

    it("aplica la decisión 63: un nombre equivalente al de otro proyecto da 409 y no cambia nada", async () => {
      crearProyecto(bd, "Mi Proyecto");
      const { id } = crearProyecto(bd, "Otro");

      const respuesta = await pedir("PATCH", `/api/proyectos/${id}`, { nombre: "mi-proyecto" });

      expect(respuesta.estado).toBe(409);
      expect(codigoDe(respuesta)).toBe("NOMBRE_REPETIDO");
      const fila = bd.prepare("SELECT nombre FROM proyecto WHERE id = ?").get(id);
      expect(fila?.["nombre"]).toBe("Otro");
    });

    it("permite cambiar solo las mayúsculas del propio nombre", async () => {
      const { id } = crearProyecto(bd, "notas");

      const respuesta = await pedir("PATCH", `/api/proyectos/${id}`, { nombre: "Notas" });

      expect(respuesta.estado).toBe(200);
    });

    it("da 404 si el proyecto no existe", async () => {
      const respuesta = await pedir("PATCH", "/api/proyectos/999", { nombre: "X" });

      expect(respuesta.estado).toBe(404);
      expect(codigoDe(respuesta)).toBe("PROYECTO_NO_ENCONTRADO");
    });

    it.each([["abc"], ["0"], ["-1"], ["1.5"], ["007"], ["9007199254740993"]])(
      "da 400 ID_INVALIDO con el id %j",
      async (id) => {
        const respuesta = await pedir("PATCH", `/api/proyectos/${id}`, { nombre: "X" });

        expect(respuesta.estado).toBe(400);
        expect(codigoDe(respuesta)).toBe("ID_INVALIDO");
      },
    );

    it("da 400 si el nombre es inválido y deja el anterior", async () => {
      const { id } = crearProyecto(bd, "Bueno");

      const respuesta = await pedir("PATCH", `/api/proyectos/${id}`, { nombre: "///" });

      expect(respuesta.estado).toBe(400);
      const fila = bd.prepare("SELECT nombre FROM proyecto WHERE id = ?").get(id);
      expect(fila?.["nombre"]).toBe("Bueno");
    });

    it("da 400 si falta el campo nombre", async () => {
      const { id } = crearProyecto(bd, "Bueno");

      expect(codigoDe(await pedir("PATCH", `/api/proyectos/${id}`, {}))).toBe("CAMPO_INVALIDO");
    });
  });

  describe("DELETE /api/proyectos/:id", () => {
    it("con la confirmación exacta: 204 sin cuerpo, y el proyecto desaparece con su raíz", async () => {
      const { id } = crearProyecto(bd, "Mate");
      crearProyecto(bd, "Física");

      const respuesta = await pedir("DELETE", `/api/proyectos/${id}`, { confirmacion: "Mate" });

      expect(respuesta.estado).toBe(204);
      expect(respuesta.texto).toBe("");
      const lista = (await pedir("GET", "/api/proyectos")).json as Array<Record<string, unknown>>;
      expect(lista.map((p) => p["nombre"])).toEqual(["Física"]);
      const raices = bd.prepare("SELECT COUNT(*) AS total FROM carpeta WHERE proyecto_id = ?").get(id);
      expect(raices?.["total"]).toBe(0);
    });

    it.each([["mate"], ["Mate "], [" Mate"], ["MATE"], [""], ["Mat"]])(
      "con la confirmación %j da 400 CONFIRMACION_INCORRECTA y no borra nada",
      async (confirmacion) => {
        const { id } = crearProyecto(bd, "Mate");
        expect(confirmacion).not.toBe("Mate");

        const respuesta = await pedir("DELETE", `/api/proyectos/${id}`, { confirmacion });

        expect(respuesta.estado).toBe(400);
        expect(codigoDe(respuesta)).toBe("CONFIRMACION_INCORRECTA");
        expect(((await pedir("GET", "/api/proyectos")).json as unknown[]).length).toBe(1);
      },
    );

    it("sin cuerpo da 400 CUERPO_INVALIDO y no borra nada", async () => {
      const { id } = crearProyecto(bd, "Mate");

      const respuesta = await pedir("DELETE", `/api/proyectos/${id}`);

      expect(respuesta.estado).toBe(400);
      expect(codigoDe(respuesta)).toBe("CUERPO_INVALIDO");
      expect(((await pedir("GET", "/api/proyectos")).json as unknown[]).length).toBe(1);
    });

    it("con una confirmación que no es texto da 400 CAMPO_INVALIDO y no borra nada", async () => {
      const { id } = crearProyecto(bd, "Mate");

      const respuesta = await pedir("DELETE", `/api/proyectos/${id}`, { confirmacion: 123 });

      expect(codigoDe(respuesta)).toBe("CAMPO_INVALIDO");
      expect(((await pedir("GET", "/api/proyectos")).json as unknown[]).length).toBe(1);
    });

    it("da 404 si el proyecto no existe", async () => {
      const respuesta = await pedir("DELETE", "/api/proyectos/999", { confirmacion: "X" });

      expect(respuesta.estado).toBe(404);
    });

    it("da 400 ID_INVALIDO con un id que no es número", async () => {
      const respuesta = await pedir("DELETE", "/api/proyectos/abc", { confirmacion: "X" });

      expect(respuesta.estado).toBe(400);
      expect(codigoDe(respuesta)).toBe("ID_INVALIDO");
    });
  });

  describe("método no permitido: 405 con la cabecera Allow", () => {
    it.each([
      ["PUT", "/api/proyectos", "GET, POST"],
      ["DELETE", "/api/proyectos", "GET, POST"],
      ["OPTIONS", "/api/proyectos", "GET, POST"],
      ["POST", "/api/proyectos/1", "PATCH, DELETE"],
      ["GET", "/api/proyectos/1", "PATCH, DELETE"],
      ["PUT", "/api/proyectos/1", "PATCH, DELETE"],
    ])("%s %s da 405 y Allow: %s", async (metodo, ruta, permitidos) => {
      // fetch no admite cuerpo en GET; en OPTIONS tampoco hace falta.
      const respuesta = await pedir(metodo, ruta, ["GET", "OPTIONS"].includes(metodo) ? undefined : {});

      expect(respuesta.estado).toBe(405);
      expect(respuesta.cabeceras.get("Allow")).toBe(permitidos);
      expect(codigoDe(respuesta)).toBe("METODO_NO_PERMITIDO");
    });

    it("un método no permitido no cambia nada en la base", async () => {
      const { id } = crearProyecto(bd, "Mate");

      await pedir("PUT", `/api/proyectos/${id}`, { nombre: "Otro" });
      await pedir("POST", `/api/proyectos/${id}`, { nombre: "Otro" });

      const lista = (await pedir("GET", "/api/proyectos")).json as Array<Record<string, unknown>>;
      expect(lista.map((p) => p["nombre"])).toEqual(["Mate"]);
    });

    it("los métodos permitidos siguen funcionando", async () => {
      expect((await pedir("GET", "/api/proyectos")).estado).toBe(200);
      expect((await pedir("POST", "/api/proyectos", { nombre: "Mate" })).estado).toBe(201);
    });
  });
});
