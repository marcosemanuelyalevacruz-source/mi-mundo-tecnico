# TP: Refactoring y tests unitarios

**Proyecto:** Mi Mundo Técnico
**Función analizada:** `limpiarNombre` (`backend/src/utilidades/limpiarNombre.ts`)
**Entorno:** Node 24, TypeScript 7 y Vitest 4.1.12

## 1. Contexto

`limpiarNombre` convierte el nombre de un proyecto en un nombre de carpeta seguro. La carpeta física de cada proyecto se llama `nombre-id` (decisión 29 de `docs/DECISIONES.md`) y esta función produce la parte `nombre`.

Ejemplo: `"Mi Proyecto: Año 2026!"` pasa a `"mi-proyecto-ano-2026"`.

Pasos de la función:

1. Quita tildes y diacríticos (`á` → `a`, `ñ` → `n`).
2. Pasa todo a minúsculas.
3. Reemplaza por un solo `-` cada grupo de caracteres que no sean `a-z`, `0-9` o `_`. Así desaparecen `/`, `\`, `.` (y por lo tanto `..`) y los espacios.
4. Quita los guiones de los extremos.
5. Recorta a 235 caracteres, para dejar lugar al sufijo `-id` dentro del límite de 255 de Linux.

## 2. Análisis de la IA

Se le pidió a Claude Code que analizara solo esta función, sin escribir código.

| # | Hallazgo | Gravedad |
|---|---|---|
| 1 | `quitarGuionesDeLosExtremos` se llama dos veces, con un recorte en el medio. La regla estaba repartida en 3 líneas y 2 variables intermedias (`recortado` y `limpio`). | Media |
| 2 | La función hace cuatro cosas: validar el tipo, normalizar, recortar y validar el resultado. Todavía es corta (unas 20 líneas). | Baja |
| 3 | Las expresiones regulares no tienen nombre; se explican en el comentario, pero no en el código. | Baja |
| 4 | La clase `ErrorNombreInvalido` convive con la función en el mismo archivo. | Muy baja |
| 5 | No hay duplicación real ni funciones largas. | — |

## 3. Mejora elegida

**Extraer una función privada `recortarSinGuiones(texto)`** que agrupe los pasos "quitar guiones de los extremos, recortar al largo máximo y volver a quitar guiones".

| | |
|---|---|
| **Ventajas** | La regla del recorte queda en un solo lugar. `limpiarNombre` se lee de arriba abajo. La función exportada y su comportamiento no cambian, así que las pruebas actuales siguen valiendo. |
| **Desventajas** | Agrega una función de pocas líneas. El beneficio es pequeño porque el archivo ya estaba bastante limpio. |
| **Riesgo** | Hay que mantener el orden exacto: quitar guiones, recortar y volver a quitar guiones. Si se recorta antes de quitar los guiones del principio, un nombre largo que empiece con símbolos perdería caracteres. Se cubre con una prueba. |
| **Alternativas descartadas** | Mover el error a otro archivo (obliga a cambiar los imports) y poner nombre a las expresiones regulares (es cosmético). |

> **Nota de verificación.** El análisis inicial decía que la mejora "elimina la doble llamada". Al revisar el código final se comprobó que no es así: la doble llamada a `quitarGuionesDeLosExtremos` **se movió** dentro de `recortarSinGuiones`, donde ahora queda documentada. Por eso no se incluye como beneficio.

## 4. Código antes y después

### Función auxiliar (sin cambios)

```typescript
/** Quita los guiones del principio y del final de un texto. */
function quitarGuionesDeLosExtremos(texto: string): string {
  return texto.replace(/^-+|-+$/g, "");
}
```

### Antes

```typescript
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
```

### Después

```typescript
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
```

Las constantes y la clase `ErrorNombreInvalido` no cambian.

## 5. Explicación de la mejora

- **El problema:** la regla "quitar guiones, recortar, volver a quitar" estaba repartida en 3 líneas, con 2 variables intermedias y una llamada repetida a `quitarGuionesDeLosExtremos`.
- **El cambio:** se reorganizó el código de esa regla. Se extrajo la función privada `recortarSinGuiones`, que agrupa los pasos "quitar guiones de los extremos, recortar al largo máximo y volver a quitar guiones". `limpiarNombre` quedó con una secuencia de pasos: validar el tipo, normalizar, recortar y verificar que no esté vacío.
- **El beneficio:** la variable intermedia `recortado` y su comentario ya no están en `limpiarNombre`; la regla de recorte vive en un solo lugar y `limpiarNombre` se lee de arriba abajo.
- **La comprobación:** las 6 pruebas originales y las 3 nuevas dieron lo mismo contra el código anterior y el nuevo, así que el comportamiento no cambió.

## 6. Pruebas unitarias

### Pruebas agregadas

```typescript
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
```

### Qué valida cada prueba

| Prueba | Qué valida |
|---|---|
| Valor que no es texto | Que un número o `undefined` no se procesen y produzcan el error propio `ErrorNombreInvalido`. Se pasa con `as unknown as string`, sin usar `any`. |
| Largo exacto | Que un nombre de exactamente 235 caracteres se conserve completo. |
| Símbolos al principio | Que los guiones iniciales se quiten **antes** de recortar. Si se recortara primero, el resultado tendría 234 letras y la prueba fallaría: protege el orden de los pasos. |

## 7. Resultados

### Antes del cambio (código y pruebas originales)

```text
 RUN  v4.1.12 /home/marcos-yaleva/mi-mundo-Tecnico/backend
 Test Files  1 passed (1)
      Tests  6 passed (6)
```

### Pruebas nuevas contra el código anterior

Esto confirma que el comportamiento no cambió:

```text
 Test Files  1 passed (1)
      Tests  9 passed (9)
```

### Después del cambio (código refactorizado y 9 pruebas)

```text
> mi-mundo-tecnico-backend@1.0.0 test
> vitest run

 RUN  v4.1.12 /home/marcos-yaleva/mi-mundo-Tecnico/backend

 ✓ tests/limpiarNombre.test.ts (9 tests) 21ms
   ✓ limpiarNombre (9)
     ✓ caso correcto (1)
       ✓ quita tildes, pasa a minúsculas y reemplaza símbolos por guiones 6ms
     ✓ datos inválidos (3)
       ✓ no permite salir de la carpeta con ../ 1ms
       ✓ lanza ErrorNombreInvalido si solo hay símbolos 2ms
       ✓ lanza ErrorNombreInvalido si el valor no es texto 1ms
     ✓ casos límite (5)
       ✓ lanza ErrorNombreInvalido con un nombre vacío 1ms
       ✓ recorta un nombre largo y deja lugar para el sufijo -id 2ms
       ✓ no deja un guion al final después de recortar 1ms
       ✓ no recorta un nombre de exactamente el largo máximo 1ms
       ✓ los símbolos del principio no gastan largo del nombre 1ms

 Test Files  1 passed (1)
      Tests  9 passed (9)
   Start at  17:47:47
   Duration  651ms (transform 159ms, setup 0ms, import 223ms, tests 21ms, environment 0ms)
```

## 8. Dónde ver el cambio en Git

El commit `b442585` contiene la versión anterior de la función. Para ver los commits que tocaron el archivo y comparar:

```bash
git log --oneline -- backend/src/utilidades/limpiarNombre.ts
git diff b442585 -- backend/src/utilidades/limpiarNombre.ts
```
