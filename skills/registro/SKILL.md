---
name: registro
description: Muestra el resumen del registro local del Guardián de Cabrestero, si la persona lo activó - cuántas veces preguntó o bloqueó, de qué tipo de hallazgo y si la acción se ejecutó después. Úsala cuando la persona pida ver el registro, el historial o las cifras del Guardián. Shows the Cabrestero Guardian local log summary.
---

# Cabrestero · Registro local del Guardián

El registro es opcional y está apagado por defecto. Si la persona lo activó (opción "Registro local del Guardián" en `/config`), el Guardián anota en su equipo la fecha, la herramienta y el tipo de hallazgo de cada pregunta o bloqueo, y si la acción se ejecutó después. Nunca anota rutas, comandos, texto ni claves.

## Pasos

1. Corre este comando tal cual:

   ```text
   node "${CLAUDE_PLUGIN_ROOT}/scripts/registro.mjs" --ingles '${user_config.mensajes_en_ingles}' "${CLAUDE_PLUGIN_DATA}"
   ```

2. Muestra el resumen completo tal como sale, sin cambiar las cifras.
3. Si dice que no hay nada anotado, explica en una frase cómo activar el registro.

## Reglas

- No abras ni muestres el archivo del registro por tu cuenta; el resumen ya trae todo lo que guarda.
- No interpretes "sin registro de ejecución" como un rechazo: Claude Code no les avisa a los hooks cuando la persona dice que no, así que puede ser un no, una interrupción o una sesión cerrada.
- Si la persona quiere borrar el registro, dile dónde está el archivo (sale al final del resumen) para que lo borre ella, o pide su permiso antes de borrarlo.
