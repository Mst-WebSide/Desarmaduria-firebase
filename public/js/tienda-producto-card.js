// Tarjeta de producto, compartida entre tienda.html (recién ingresados),
// tienda-catalogo.html (grilla completa) y tienda-repuesto.html
// (relacionados), para no duplicar el markup. El link de navegación y el
// botón "Agregar al carro" van por separado (no un botón adentro de un
// <a>, que no es HTML válido) dentro del mismo contenedor de tarjeta.
function tarjetaProducto(p) {
  const compat = p.vehiculo_marca ? `${p.vehiculo_marca} ${p.vehiculo_modelo || ''} ${p.vehiculo_anio || ''}`.trim() : (p.origen === 'bodega' ? 'Repuesto de bodega (compra directa)' : 'Repuesto de desarme');
  let badge;
  if (p.cantidad_disponible === 1) badge = '<span class="badge bajo-stock">Última unidad</span>';
  else if (p.bajo_stock) badge = '<span class="badge bajo-stock">Pocas unidades</span>';
  else badge = '<span class="badge completada">En stock</span>'; // reutiliza el verde de "venta completada"
  const idAttr = encodeURIComponent(p.id);
  const foto = Array.isArray(p.fotos) && p.fotos[0];
  return `
    <div class="producto-card">
      <a href="/tienda-repuesto.html?id=${idAttr}" class="producto-card-link">
        <div class="producto-foto">${foto ? `<img src="${foto}" alt="${p.nombre}" loading="lazy">` : 'Sin foto disponible'}</div>
        <div class="producto-info">
          ${p.codigo ? `<div class="producto-codigo">COD. ${p.codigo}</div>` : ''}
          <div class="producto-nombre">${p.nombre}</div>
          <div class="producto-compat">${compat}</div>
          <div class="producto-precio-fila">
            <span class="producto-precio">${fmtCLP.format(p.precio_venta)}</span>
            ${badge}
          </div>
        </div>
      </a>
      <button type="button" class="btn secundario pequeno btn-agregar-carro" data-id-repuesto="${idAttr}" style="width:calc(100% - 28px); margin:0 14px 14px">🛒 Agregar al carro</button>
    </div>`;
}

// Delega el click de cualquier botón "Agregar al carro" presente en la
// página (event delegation — las tarjetas se insertan dinámicamente).
document.addEventListener('click', (e) => {
  const boton = e.target.closest('.btn-agregar-carro');
  if (!boton) return;
  e.preventDefault();
  const id = decodeURIComponent(boton.dataset.idRepuesto);
  boton.disabled = true;
  TiendaComun.agregarAlCarro(id, 1).finally(() => {
    boton.disabled = false;
  });
});
