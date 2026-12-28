import { describe, expect, it } from "vitest";
import { ErrorHttp } from "../src/servidor/respuestas.js";
import { leerId, leerTextoDelCuerpo } from "../src/servidor/validaciones.js";

/** Ejecuta `operacion` y devuelve el ErrorHttp que lanza; falla si lanza otra cosa o nada. */
function capturarErrorHttp(operacion: () => unknown): ErrorHttp {
  try {
    operacion();
  } catch (error) {
    if (error instanceof ErrorHttp) {
      return error;
    }
    throw error;
  }
  throw new Error("La operación debía lanzar un ErrorHttp y no lanzó nada.");
}

describe("leerId", () => {
  describe("caso correcto", () => {
    it.each([
      ["1", 1],
      ["7", 7],
      ["12345", 12345],
    ])("convierte %j en el número %i", (texto, esperado) => {
      expect(leerId(texto)).toBe(esperado);
    });
  });

  describe("datos inválidos: responde 400 ID_INVALIDO", () => {
    it.each([["abc"], ["1.5"], ["-1"], ["0"], ["007"], ["1e3"], [" 7"], ["7 "], ["0x10"], ["7abc"], [""]])(
      "rechaza %j",
      (texto) => {
        const error = capturarErrorHttp(() => leerId(texto));

        expect(error.estado).toBe(400);
        expect(error.codigo).toBe("ID_INVALIDO");
      },
    );
  });

  describe("caso límite", () => {
    it("acepta el mayor entero seguro de JavaScript", () => {
      expect(leerId(String(Number.MAX_SAFE_INTEGER))).toBe(Number.MAX_SAFE_INTEGER);
    });

    it("rechaza un número más grande que el mayor entero seguro, que perdería precisión", () => {
      expect(capturarErrorHttp(() => leerId("9007199254740993")).codigo).toBe("ID_INVALIDO");
    });

    it("rechaza lo que no es texto (por ejemplo, una lista de parámetros)", () => {
      expect(capturarErrorHttp(() => leerId(["1", "2"] as unknown as string)).codigo).toBe("ID_INVALIDO");
      expect(capturarErrorHttp(() => leerId(undefined as unknown as string)).codigo).toBe("ID_INVALIDO");
    });
  });
});

describe("leerTextoDelCuerpo", () => {
  describe("caso correcto", () => {
    it("devuelve el texto del campo pedido", () => {
      expect(leerTextoDelCuerpo({ nombre: "Mate" }, "nombre")).toBe("Mate");
    });

    it("devuelve el texto tal cual, sin recortar ni cambiar nada", () => {
      expect(leerTextoDelCuerpo({ nombre: "  Año  " }, "nombre")).toBe("  Año  ");
    });

    it("ignora los campos de más", () => {
      expect(leerTextoDelCuerpo({ nombre: "Mate", id: 99, otro: {} }, "nombre")).toBe("Mate");
    });

    it("acepta un texto vacío: decidir si el nombre sirve le toca a quien lo usa", () => {
      expect(leerTextoDelCuerpo({ nombre: "" }, "nombre")).toBe("");
    });
  });

  describe("el cuerpo no es un objeto: responde 400 CUERPO_INVALIDO", () => {
    // Express deja `req.body` en undefined si la petición no trajo JSON.
    it.each([[undefined], [null], ["texto"], [42], [true], [["nombre"]]])("rechaza %j", (cuerpo) => {
      const error = capturarErrorHttp(() => leerTextoDelCuerpo(cuerpo, "nombre"));

      expect(error.estado).toBe(400);
      expect(error.codigo).toBe("CUERPO_INVALIDO");
    });
  });

  describe("el campo falta o no es texto: responde 400 CAMPO_INVALIDO", () => {
    it.each([[{}], [{ nombre: 123 }], [{ nombre: null }], [{ nombre: ["Mate"] }], [{ nombre: { x: 1 } }], [{ otro: "Mate" }]])(
      "rechaza %j",
      (cuerpo) => {
        const error = capturarErrorHttp(() => leerTextoDelCuerpo(cuerpo, "nombre"));

        expect(error.estado).toBe(400);
        expect(error.codigo).toBe("CAMPO_INVALIDO");
      },
    );

    it("el mensaje nombra el campo que falta", () => {
      const error = capturarErrorHttp(() => leerTextoDelCuerpo({}, "confirmacion"));

      expect(error.message).toContain("confirmacion");
    });
  });
});
