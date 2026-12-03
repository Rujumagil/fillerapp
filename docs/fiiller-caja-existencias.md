# Existencias de Caja

En **Caja → Abrir existencias**, un usuario autorizado puede consultar las piezas de venta y los insumos, buscar por categoría, sumar o restar, y anotar un motivo. Las piezas solo aceptan enteros; los insumos aceptan la unidad de almacén. El cajero no puede cambiar precios, costos, nombres, recetas, cuentas ni roles.

- Los pedidos y Caja actualizan la misma existencia de venta bajo bloqueo de fila. Una pausa cambia la disponibilidad del producto, sin cambiar sus piezas ni cancelar pedidos previos. Solo se puede reactivar una pausa creada en Caja, no un producto retirado. Una baja posterior de Administración prevalece. La sincronización normal del menú no levanta una pausa.
- Los insumos se ajustan en la misma tabla de almacén y quedan registrados en sus movimientos; no recalculan la disponibilidad de recetas. Si falta un insumo, Caja puede pausar manualmente los platillos afectados.
- La bitácora conserva saldo antes y después, motivo, hora y usuario de operación. Si se pierde una respuesta, la misma referencia puede verificarse sin repetir el ajuste.
- El menú del cliente sigue mostrando disponibilidad, no el conteo. **La API anterior del catálogo público todavía devuelve el campo stock para el flujo de carrito.** Separar también el contrato público de datos requiere otro cambio coordinado; esta entrega no revoca ese acceso ni altera las validaciones de compra.

## Activación
1. Revisar el PR y la migración aditiva antes de instalarla en el proyecto compartido. No contiene movimientos de datos operativos ni altera saldos al instalarse.
2. Confirmar las funciones para Caja y la restricción para usuarios externos antes de publicar la pantalla. No probar entradas/salidas sobre productos reales sin una prueba acordada.
3. Publicar el frontend de GitHub Pages una vez instalada la migración. Si el frontend se publica antes, informa que el control no está habilitado en lugar de simular que guardó.
4. Si se retira la interfaz, conservar bitácora y pausas; no eliminar tablas ni desactivar el disparador sin conciliar primero las pausas vigentes.

## Verificación aislada
- PostgreSQL local con PGlite 0.6.1: `node tests/fiiller-cashier-inventory-sql.cjs`.
- Chromium con Playwright 1.56.1: `node tests/fiiller-cashier-inventory-browser.cjs`.
- Las suites usan cuentas e inventario de prueba, sin escribir en el entorno productivo.

### Vistas Cocina y Retail

Caja usa el campo `filler_products.product_type` ya existente: `cocina` para
preparados y `retail` para mostrador. La migración
`fiiller_cashier_product_type` lo agrega al resultado de
`filler_cashier_inventory_list()`, sin editar existencias ni catálogo.
Instálala antes del despliegue de la pantalla nueva. Cualquier producto sin
clasificación reconocida aparece en **Sin clasificar**, no se oculta ni se
asigna por nombre. **Insumos** y **Movimientos** tienen vistas propias.
Pausar o reactivar abre una confirmación separada con motivo obligatorio.
Para revertir la pantalla basta revertir el despliegue; la clave adicional
del resultado es compatible con el cliente anterior.
