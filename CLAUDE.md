# Reglas del proyecto (para Claude Code)

- El usuario es Jhon Leder Palacios, técnico de instalaciones de fibra. Habla en español; responde y escribe la interfaz en español.
- Mantener la paleta oscura con rojo.
- Reglas de negocio que no se deben perder (algunas las aplicaba Claude a mano y aún no están en el código; son buen primer paso para automatizar):
  - Por cada DECO se descuenta 1 HDMI, 1 PILA AA X2 y 1 CONTROL (código 00008423, desde el 04-dic-2026).
  - Por cada DONGLE se descuenta solo 1 PILA AAA X2 (sin HDMI).
  - En la lista de Inventario no se muestran los códigos en cero ni los equipos con serial (ONT, DECO, DONGLE, ACCES POINT) salvo al buscarlos.
  - Avisar antes de registrar un serial que ya existe.
  - No pasar por alto las transferencias de material.
  - Transferencia: si el origen es Jhon Leder Palacios se resta del inventario; si es otro técnico se suma.
- Los datos viven en localStorage (claves `inv:*`). Antes de cambiar la estructura de datos, mantener compatibilidad o migrar.
