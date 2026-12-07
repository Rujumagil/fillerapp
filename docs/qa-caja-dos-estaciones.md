# Piloto de turno: Fiiller Caja
Usar dos cuentas distintas y dos dispositivos de Caja. Si se usa un ambiente de prueba, verificar que el proyecto de datos, el envío de avisos y sus suscripciones estén aislados de producción. No usar pedidos ni contactos reales para esta prueba.

## Antes del turno
1. Ejecutar `node --test tests/cashier-dashboard.test.cjs tests/cashier-two-stations.test.cjs`.
2. Aplicar la migración a pruebas y confirmar que el nuevo tablero carga los pedidos con responsable. La versión previa debe seguir cargando sin conocer esa relación. No publicar una versión que requiera la migración antes de que la relación se vea en la API.
3. Abrir el tablero candidato en ambos equipos. Usar Caja 1 y Caja 2 y activar el sonido en cada equipo. Autorizar push solo si se comprueba con suscripciones de pruebas. Verificar que "Al día" aparece.

## Prueba de aceptación
- Dos pedidos ficticios A y B. Ambos deben aparecer como Nuevos.
- Las dos cuentas pulsan "Tomar pedido" del folio A casi al mismo tiempo. Solo se registra un responsable. Confirmar alias y hora en ambos tableros y que el folio pase a Preparando.
- Al tomar A debe desaparecer su aviso en ambas cajas conectadas tras sincronizar. B debe seguir en la cola y sonar. Al tomar B se detiene la alarma.
- Repetir con una caja sin red: se muestra "Sin conexión", los botones de pedido quedan bloqueados y se conserva la última lectura. Al volver la red, la caja actualiza el responsable y retira el aviso del que ya no está Nuevo.
- Confirmar lectura de nombres, folio, recolección y notas en los equipos reales. Verificar entrega con folio y que Existencias abre. El push con la app cerrada podría seguir visible aun después de aceptar; probar y documentar por dispositivo sin confundirlo con la alarma en pantalla.
- Si no concuerdan responsable, estado o alarma, detener el lanzamiento. No arreglar durante un turno activo.

## Publicación después de aprobar
Aplicar primero la migración en producción en una ventana acordada y verificar que la API reconoce la relación. Solo después integrar y abrir la nueva Caja en dos dispositivos. Si falla, revertir la versión de la app y volver a abrirla; la tabla nueva es aditiva. Conservar las aceptaciones registradas, no borrar tablas ni rehacer pedidos.
