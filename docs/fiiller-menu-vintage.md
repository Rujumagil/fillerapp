# Menú vintage de Fiiller Café

Rediseño del escaparate que utiliza el catálogo compartido y el carrito existentes.
Los WebP se generan a partir de las imágenes preparadas para Fiiller. Los PNG
originales se entregaron por separado; conservan su resolución original.

`fiiller-vintage-photos.js` resuelve exclusivamente los SKU comprobados. Los
artículos sin coincidencia confirmada mantienen su imagen existente. No se
asignaron imágenes de copa de fruta al cóctel de fruta, de licuado a jugo ni de
Choco Milk a un licuado genérico. Salchicha conserva la ilustración del menú.
Chilaquiles pausados, lasaña y pastel no se publican ni se habilitan aquí.

El nombre “Pizzetas Fiiller” y $37 MXN están en los datos **sintéticos** de la
vista de revisión y la prueba, no en la lógica de la tienda. Publicar otro
precio/nombre requiere un cambio autorizado de catálogo y verificar el total
confirmado y las promos con el catálogo actualizado. No cambiar el precio desde
el código del escaparate. Esta rama no cambia Supabase, Caja, Cocina ni hosting.

## Pruebas

Instalar Playwright de forma local o temporal, con Chromium. Ejecutar:

```sh
node tests/fiiller-vintage-menu-browser.cjs
node tests/fiiller-menu-card-footer.cjs
```

La primera prueba usa solamente un servidor local e intercepta toda la salida
del navegador. Prueba el buscador, la asignación de fotos, los tamaños, el
estado agotado, la ausencia de productos pausados, el precio de $37 y el pedido
simulado para mañana. No manda pedidos a cocina, no modifica stock ni cobra.
