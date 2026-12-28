import { readdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { connect, type AddressInfo } from "node:net";
import { networkInterfaces } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { abrirBaseDeDatos, RUTA_EN_MEMORIA } from "../src/baseDeDatos/conexion.js";
import { crearApp } from "../src/servidor/app.js";
import {
  ErrorConfiguracion,
  HOST_ESCUCHA,
  iniciarServidor,
  leerPuerto,
  PUERTO_POR_DEFECTO,
  type ServidorIniciado,
} from "../src/servidor/arranque.js";

/** Resultado de intentar abrir una conexión TCP a `host:puerto`. */
const CONECTO = "conectó";

/**
 * Intenta abrir una conexión TCP y devuelve `"conectó"` o el código del error
 * (`ECONNREFUSED` = no hay nadie escuchando en esa dirección).
 */
function intentarConectar(host: string, puerto: number): Promise<string> {
  return new Promise((resolver) => {
    const conexion = connect({ host, port: puerto, timeout: 2000 });
    conexion.once("connect", () => {
      conexion.destroy();
      resolver(CONECTO);
    });
    conexion.once("timeout", () => {
      conexion.destroy();
      resolver("TIMEOUT");
    });
    conexion.once("error", (error: NodeJS.ErrnoException) => resolver(error.code ?? "ERROR"));
  });
}

/** Direcciones IPv4 de las interfaces de red de esta computadora que no son la local (la red o el wifi). */
function direccionesDeRed(): string[] {
  return Object.values(networkInterfaces())
    .flat()
    .filter((interfaz) => interfaz !== undefined && interfaz.family === "IPv4" && !interfaz.internal)
    .map((interfaz) => interfaz?.address ?? "");
}

describe("leerPuerto", () => {
  describe("caso correcto", () => {
    it("sin PUERTO usa el puerto por defecto, 3000", () => {
      expect(PUERTO_POR_DEFECTO).toBe(3000);
      expect(leerPuerto({})).toBe(3000);
    });

    it.each([[""], ["   "]])("con PUERTO vacío (%j) usa el puerto por defecto", (valor) => {
      expect(leerPuerto({ PUERTO: valor })).toBe(3000);
    });

    it("usa el valor de PUERTO, sin espacios en los extremos", () => {
      expect(leerPuerto({ PUERTO: "8080" })).toBe(8080);
      expect(leerPuerto({ PUERTO: " 8080 " })).toBe(8080);
    });
  });

  describe("datos inválidos: lanza ErrorConfiguracion que nombra PUERTO", () => {
    it.each([["abc"], ["3000abc"], ["1e3"], ["80.5"], ["-1"], ["+3000"], ["0x50"], ["0"], ["65536"], ["99999999999"]])(
      "rechaza PUERTO=%j",
      (valor) => {
        const intento = () => leerPuerto({ PUERTO: valor });

        expect(intento).toThrow(ErrorConfiguracion);
        expect(intento).toThrow(/PUERTO/);
      },
    );
  });

  describe("casos límite", () => {
    it("acepta el puerto más bajo (1) y el más alto (65535)", () => {
      expect(leerPuerto({ PUERTO: "1" })).toBe(1);
      expect(leerPuerto({ PUERTO: "65535" })).toBe(65535);
    });
  });
});

describe("iniciarServidor", () => {
  /** Servidores que una prueba dejó abiertos: se cierran al terminar. */
  let abiertos: ServidorIniciado[];

  beforeEach(() => {
    abiertos = [];
  });

  afterEach(async () => {
    for (const iniciado of abiertos) {
      if (iniciado.servidor.listening) {
        await iniciado.cerrar();
      }
    }
  });

  /** Arranca una app real con base en memoria en un puerto libre. */
  async function arrancar(puerto = 0): Promise<ServidorIniciado> {
    const bd = abrirBaseDeDatos(RUTA_EN_MEMORIA);
    const iniciado = await iniciarServidor(crearApp(bd), puerto);
    abiertos.push({ ...iniciado, cerrar: async () => { await iniciado.cerrar(); bd.close(); } });
    return iniciado;
  }

  describe("escucha solo en 127.0.0.1", () => {
    it("la dirección fija es 127.0.0.1", () => {
      expect(HOST_ESCUCHA).toBe("127.0.0.1");
    });

    it("el servidor queda enlazado exactamente a 127.0.0.1 (IPv4), no a 0.0.0.0 ni a ::", async () => {
      const { servidor } = await arrancar();

      const direccion = servidor.address() as AddressInfo;

      expect(direccion.address).toBe("127.0.0.1");
      expect(direccion.family).toBe("IPv4");
      expect(direccion.address).not.toBe("0.0.0.0");
      expect(direccion.address).not.toBe("::");
    });

    it("devuelve el puerto real cuando se pide el puerto 0 (uno libre)", async () => {
      const { servidor, puerto } = await arrancar(0);

      expect(puerto).toBeGreaterThan(0);
      expect(puerto).toBe((servidor.address() as AddressInfo).port);
    });

    it("control: desde 127.0.0.1 sí se conecta y responde la API", async () => {
      const { puerto } = await arrancar();

      expect(await intentarConectar("127.0.0.1", puerto)).toBe(CONECTO);
      const respuesta = await fetch(`http://127.0.0.1:${puerto}/api/proyectos`);
      expect(respuesta.status).toBe(200);
    });
  });

  describe("no conecta desde otra interfaz ni otra dirección", () => {
    it("127.0.0.2 (otra dirección de la misma interfaz local) rechaza la conexión", async () => {
      const { puerto } = await arrancar();

      expect(await intentarConectar("127.0.0.2", puerto)).toBe("ECONNREFUSED");
    });

    it("control: un servidor abierto a todas las interfaces (0.0.0.0) SÍ se alcanza por 127.0.0.2, así que la prueba anterior distingue", async () => {
      const abierto = createServer();
      await new Promise<void>((resolver) => abierto.listen(0, "0.0.0.0", resolver));
      const puerto = (abierto.address() as AddressInfo).port;

      const resultado = await intentarConectar("127.0.0.2", puerto);
      await new Promise<void>((resolver) => abierto.close(() => resolver()));

      expect(resultado).toBe(CONECTO);
    });

    it("la dirección IPv6 local (::1) no conecta", async () => {
      const { puerto } = await arrancar();

      // ECONNREFUSED si esta computadora tiene IPv6; otro código si no lo tiene. En ningún caso conecta.
      expect(await intentarConectar("::1", puerto)).not.toBe(CONECTO);
    });

    const direcciones = direccionesDeRed();

    it.skipIf(direcciones.length === 0)(
      `la IP de esta computadora en la red (${direcciones.join(", ") || "ninguna en este equipo"}) rechaza la conexión`,
      async () => {
        const { puerto } = await arrancar();

        for (const direccion of direcciones) {
          expect(await intentarConectar(direccion, puerto), direccion).toBe("ECONNREFUSED");
        }
      },
    );

    it.skipIf(direcciones.length === 0)(
      "control: un servidor abierto a todas las interfaces SÍ se alcanza por la IP de la red",
      async () => {
        const abierto = createServer();
        await new Promise<void>((resolver) => abierto.listen(0, "0.0.0.0", resolver));
        const puerto = (abierto.address() as AddressInfo).port;

        const resultado = await intentarConectar(direcciones[0] ?? "", puerto);
        await new Promise<void>((resolver) => abierto.close(() => resolver()));

        expect(resultado).toBe(CONECTO);
      },
    );
  });

  describe("errores y cierre", () => {
    it("si el puerto ya está en uso, lanza ErrorConfiguracion que sugiere cambiar PUERTO", async () => {
      const { puerto } = await arrancar();

      const intento = iniciarServidor(crearApp(abrirBaseDeDatos(RUTA_EN_MEMORIA)), puerto);

      await expect(intento).rejects.toThrow(ErrorConfiguracion);
      await expect(intento).rejects.toThrow(/PUERTO/);
    });

    it("cerrar() libera el puerto: después ya no conecta", async () => {
      const bd = abrirBaseDeDatos(RUTA_EN_MEMORIA);
      const iniciado = await iniciarServidor(crearApp(bd), 0);

      await iniciado.cerrar();
      bd.close();

      expect(await intentarConectar("127.0.0.1", iniciado.puerto)).toBe("ECONNREFUSED");
    });

    it("cerrar() también termina con una conexión abierta (keep-alive) y no deja colgado el proceso", async () => {
      const { puerto, cerrar } = await arrancar();
      const respuesta = await fetch(`http://127.0.0.1:${puerto}/api/proyectos`, {
        headers: { Connection: "keep-alive" },
      });
      await respuesta.text();

      await expect(cerrar()).resolves.toBeUndefined();
    });
  });
});

describe("el código no abre el servidor a otras interfaces", () => {
  /** Ruta de la carpeta `src` del backend. */
  const carpetaSrc = fileURLToPath(new URL("../src", import.meta.url));

  /** Todas las líneas con `.listen(` de los archivos de `src`, como `archivo: línea`. */
  function lineasConListen(): string[] {
    const resultado: string[] = [];
    for (const archivo of readdirSync(carpetaSrc, { recursive: true, encoding: "utf8" })) {
      if (!archivo.endsWith(".ts")) {
        continue;
      }
      for (const linea of readFileSync(join(carpetaSrc, archivo), "utf8").split("\n")) {
        if (linea.includes(".listen(") && !linea.trim().startsWith("*") && !linea.trim().startsWith("//")) {
          resultado.push(`${archivo}: ${linea.trim()}`);
        }
      }
    }
    return resultado;
  }

  it("solo arranque.ts pone a escuchar, y siempre con HOST_ESCUCHA", () => {
    const lineas = lineasConListen();

    expect(lineas).toHaveLength(1);
    expect(lineas[0]).toMatch(/^servidor[\\/]arranque\.ts: .*HOST_ESCUCHA/);
  });
});
