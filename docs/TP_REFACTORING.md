Código antes
export function limpiarNombre(nombre: string): string {
  // Defensa ante datos que llegan de fuera (por ejemplo, desde el servidor),
  // donde TypeScript no puede garantizar el tipo.
  if (typeof nombre !== "string") {
    throw new ErrorNombreInvalido("El nombre del proyecto debe ser un texto.");
  }

  const sinTildes = nombre.normalize("NFD").replace(/\p{M}/gu, "");
  const conGuiones = sinTildes.toLowerCase().replace(/[^a-z0-9_]+/g, "-");
  const recortado = quitarGuionesDeLosExtremos(conGuiones).slice(0, LARGO_MAXIMO_NOMBRE_LIMPIO);
  // El recorte puede dejar un guion al final: se vuelve a limpiar.
  const limpio = quitarGuionesDeLosExtremos(recortado);

  if (limpio === "") {
    throw new ErrorNombreInvalido(
      `El nombre "${nombre}" no tiene letras ni números que se puedan usar como carpeta.`,
    );
  }
  return limpio;
}

Código después
/**
 * Quita los guiones de los extremos y recorta el texto al largo máximo.
 *
 * Se quitan los guiones antes de recortar para que los del principio no gasten
 * largo, y otra vez después porque el recorte puede dejar un guion al final.
 */
function recortarSinGuiones(texto: string): string {
  const sinGuiones = quitarGuionesDeLosExtremos(texto);
  return quitarGuionesDeLosExtremos(sinGuiones.slice(0, LARGO_MAXIMO_NOMBRE_LIMPIO));
}

export function limpiarNombre(nombre: string): string {
  // Defensa ante datos que llegan de fuera (por ejemplo, desde el servidor),
  // donde TypeScript no puede garantizar el tipo.
  if (typeof nombre !== "string") {
    throw new ErrorNombreInvalido("El nombre del proyecto debe ser un texto.");
  }

  const sinTildes = nombre.normalize("NFD").replace(/\p{M}/gu, "");
  const conGuiones = sinTildes.toLowerCase().replace(/[^a-z0-9_]+/g, "-");
  const limpio = recortarSinGuiones(conGuiones);

  if (limpio === "") {
    throw new ErrorNombreInvalido(
      `El nombre "${nombre}" no tiene letras ni números que se puedan usar como carpeta.`,
    );
  }
  return limpio;
}

Explicacion


Pruebas agregadas
// En "datos inválidos"
it("lanza ErrorNombreInvalido si el valor no es texto", () => {
  expect(() => limpiarNombre(123 as unknown as string)).toThrow(ErrorNombreInvalido);
  expect(() => limpiarNombre(undefined as unknown as string)).toThrow(ErrorNombreInvalido);
});

// En "casos límite"
it("no recorta un nombre de exactamente el largo máximo", () => {
  const nombre = "a".repeat(LARGO_MAXIMO_NOMBRE_LIMPIO);
  expect(limpiarNombre(nombre)).toBe(nombre);
});

it("los símbolos del principio no gastan largo del nombre", () => {
  const nombre = `!!!${"a".repeat(LARGO_MAXIMO_NOMBRE_LIMPIO)}`;
  expect(limpiarNombre(nombre)).toBe("a".repeat(LARGO_MAXIMO_NOMBRE_LIMPIO));
});

Resultado de correr las pruebas
Antes del cambio  (código y pruebas originales):
 RUN  v4.1.12 /home/marcos-yaleva/mi-mundo-Tecnico/backend
 Test Files  1 passed (1)
      Tests  6 passed (6)

Pruebas nuevas contra el código anterior. Esto confirma que el comportamiento no cambió:
 Test Files  1 passed (1)
      Tests  9 passed (9)

Después del cambio (código refactorizado y 9 pruebas):
 RUN  v4.1.12 /home/marcos-yaleva/mi-mundo-Tecnico/backend
 Test Files  1 passed (1)
      Tests  9 passed (9)

