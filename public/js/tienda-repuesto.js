(function () {
  TiendaComun.iniciar('catalogo');

  function escaparHtml(texto) {
    const div = document.createElement('div');
    div.textContent = texto;
    return div.innerHTML;
  }

  const id = new URLSearchParams(location.search).get('id');
  const cont = document.getElementById('contenido-ficha');
  if (!id) {
    cont.innerHTML = '<div class="vacio-tienda">Repuesto no encontrado. <a href="/tienda-catalogo.html">Volver al catálogo</a>.</div>';
    return;
  }

  fetch(`/api/tienda/repuestos/${encodeURIComponent(id)}`)
    .then((r) => {
      if (!r.ok) throw new Error('no encontrado');
      return r.json();
    })
    .then(async (p) => {
      const negocio = await TiendaComun.obtenerNegocio();
      const compat = p.vehiculo_marca ? `${p.vehiculo_marca} ${p.vehiculo_modelo || ''} ${p.vehiculo_anio || ''}`.trim() : null;
      const mensaje = `Hola, tengo una consulta sobre este repuesto:\n"${p.nombre}"${p.codigo ? ` (código ${p.codigo})` : ''}${compat ? ` para ${compat}` : ''} — ${fmtCLP.format(p.precio_venta)}.`;
      const wa = TiendaComun.linkWhatsapp(negocio.telefono_dueno, mensaje);

      let badgeStock;
      if (p.cantidad_disponible === 1) badgeStock = '<span class="badge bajo-stock">Última unidad</span>';
      else if (p.bajo_stock) badgeStock = `<span class="badge bajo-stock">Pocas unidades · ${p.cantidad_disponible} disponibles</span>`;
      else badgeStock = `<span class="badge completada">En stock · ${p.cantidad_disponible} disponibles</span>`;

      const fotos = Array.isArray(p.fotos) ? p.fotos : [];
      const fotoPrincipal = fotos.length
        ? `<div class="ficha-foto-principal"><img src="${fotos[0]}" alt="${escaparHtml(p.nombre)}" id="ficha-foto-grande"></div>
           ${fotos.length > 1 ? `<div class="ficha-galeria-miniaturas">${fotos.map((f, i) => `<button type="button" data-src="${f}" class="${i === 0 ? 'activa' : ''}"><img src="${f}" alt="Foto ${i + 1}"></button>`).join('')}</div>` : ''}`
        : '<div class="ficha-foto-principal">Sin foto disponible<br>(el equipo puede enviarte fotos por WhatsApp)</div>';

      cont.innerHTML = `
        <div class="migas-tienda"><a href="/tienda-catalogo.html">Catálogo</a> / <a href="/tienda-catalogo.html?categoria=${encodeURIComponent(p.categoria)}">${escaparHtml(p.categoria)}</a> / ${escaparHtml(p.nombre)}</div>
        <div class="ficha-producto">
          <div>
            ${fotoPrincipal}
          </div>
          <div>
            ${p.codigo ? `<div class="ficha-codigo">CÓDIGO · ${escaparHtml(p.codigo)}</div>` : ''}
            <h1>${escaparHtml(p.nombre)}</h1>
            ${compat ? `<p class="subtitulo">🚗 Compatible con <strong>${escaparHtml(compat)}</strong></p>` : ''}
            <div class="ficha-precio">${fmtCLP.format(p.precio_venta)}</div>
            ${badgeStock}
            <div class="ficha-info-grid">
              <div class="celda"><div class="etiqueta">Categoría</div><div class="valor">${escaparHtml(p.categoria)}</div></div>
              <div class="celda"><div class="etiqueta">Origen</div><div class="valor">${p.origen === 'bodega' ? 'Compra directa' : 'Repuesto de desarme'}</div></div>
            </div>
            <div class="ficha-acciones">
              <button type="button" class="btn btn-agregar-carro" data-id-repuesto="${encodeURIComponent(p.id)}">🛒 Agregar al carro</button>
              ${wa ? `<a href="${wa}" target="_blank" rel="noopener" class="btn secundario">💬 Consultar por WhatsApp</a>` : ''}
              <a href="/tienda-catalogo.html" class="btn secundario">Volver al catálogo</a>
            </div>
            <p class="ficha-nota">El pago y el retiro se coordinan por WhatsApp. El precio puede variar según el estado real de la pieza al momento del retiro.</p>
          </div>
        </div>
        ${
          p.relacionados && p.relacionados.length
            ? `<div class="seccion-relacionados">
                <h2>Otros repuestos de "${escaparHtml(p.categoria)}"</h2>
                <div class="grilla-productos">${p.relacionados.map(tarjetaProducto).join('')}</div>
              </div>`
            : ''
        }
      `;

      cont.querySelectorAll('.ficha-galeria-miniaturas button').forEach((btn) => {
        btn.addEventListener('click', () => {
          document.getElementById('ficha-foto-grande').src = btn.dataset.src;
          cont.querySelectorAll('.ficha-galeria-miniaturas button').forEach((b) => b.classList.toggle('activa', b === btn));
        });
      });
    })
    .catch(() => {
      cont.innerHTML = '<div class="vacio-tienda">No encontramos ese repuesto — puede que ya se haya vendido. <a href="/tienda-catalogo.html">Volver al catálogo</a>.</div>';
    });
})();
