(function () {
  TiendaComun.iniciar('carrito');
  const cont = document.getElementById('contenido-carrito');

  function filaCarrito(item) {
    const compat = item.vehiculo_marca ? `${item.vehiculo_marca} ${item.vehiculo_modelo || ''} ${item.vehiculo_anio || ''}`.trim() : (item.origen === 'bodega' ? 'Bodega (compra directa)' : 'Repuesto de desarme');
    return `
      <div class="fila-carrito" data-id="${encodeURIComponent(item.id)}">
        <div>
          <div class="nombre">${item.nombre}</div>
          <div class="compat">${compat}${item.codigo ? ` · COD. ${item.codigo}` : ''}</div>
        </div>
        <div class="cantidad-control">
          <button type="button" class="btn secundario pequeno btn-restar">−</button>
          <input type="number" min="1" max="${item.cantidad_disponible}" value="${item.cantidad}" class="input-cantidad">
          <button type="button" class="btn secundario pequeno btn-sumar">+</button>
        </div>
        <div class="precio-linea">${fmtCLP.format(item.subtotal)}</div>
        <button type="button" class="btn secundario pequeno btn-quitar" title="Quitar">✕</button>
      </div>`;
  }

  async function cargarYRenderCarro() {
    const cliente = await TiendaComun.obtenerCliente();
    if (!cliente) {
      location.href = TiendaComun.volverAIniciarUrl();
      return;
    }
    const carrito = await TiendaComun.obtenerResumenCarrito();
    TiendaComun.actualizarBadgeCarrito(carrito.cantidad_items);

    if (carrito.items.length === 0) {
      cont.innerHTML = `
        <h1>Mi carro</h1>
        <div class="vacio-tienda">
          Tu carro está vacío.<br>
          <a href="/tienda-catalogo.html" class="btn" style="margin-top:14px; display:inline-flex">Ver catálogo</a>
        </div>`;
      return;
    }

    cont.innerHTML = `
      <h1>Mi carro</h1>
      <div class="card" id="lista-carrito">${carrito.items.map(filaCarrito).join('')}</div>
      <div class="card">
        <div class="resumen-total"><span>Total</span><span>${fmtCLP.format(carrito.total)}</span></div>
      </div>
      <div class="card" id="panel-envio">
        <h2 style="margin-top:0">Dirección de envío</h2>
        <form id="form-checkout">
          <label for="c-direccion">Dirección</label>
          <input id="c-direccion" required placeholder="Calle y número">
          <div class="fila" style="grid-template-columns:1fr 1fr">
            <div><label for="c-comuna">Comuna</label><input id="c-comuna" required></div>
            <div><label for="c-ciudad">Ciudad / Región</label><input id="c-ciudad"></div>
          </div>
          <label for="c-telefono">Teléfono de contacto</label>
          <input id="c-telefono" required placeholder="+56 9 ___ ___">
          <label for="c-indicaciones">Indicaciones para la entrega (opcional)</label>
          <textarea id="c-indicaciones" placeholder="Ej: depto 302, dejar en conserjería..."></textarea>
          <div id="mensaje-checkout"></div>
          <div style="margin-top:16px"><button class="btn" type="submit" style="width:100%">Confirmar pedido</button></div>
          <p class="ficha-nota">Al confirmar, se crea el pedido y te escribimos por WhatsApp para coordinar el pago y la entrega.</p>
        </form>
      </div>
    `;

    TiendaComun.obtenerCliente().then((cliente) => {
      const d = cliente && cliente.direccion_envio;
      if (!d) return;
      document.getElementById('c-direccion').value = d.direccion || '';
      document.getElementById('c-comuna').value = d.comuna || '';
      document.getElementById('c-ciudad').value = d.ciudad || '';
      document.getElementById('c-telefono').value = d.telefono_contacto || '';
      document.getElementById('c-indicaciones').value = d.indicaciones || '';
    });

    document.getElementById('lista-carrito').addEventListener('click', async (e) => {
      const fila = e.target.closest('.fila-carrito');
      if (!fila) return;
      const id = decodeURIComponent(fila.dataset.id);
      const input = fila.querySelector('.input-cantidad');

      if (e.target.closest('.btn-quitar')) {
        await fetch(`/api/tienda/carrito/${encodeURIComponent(id)}`, { method: 'DELETE' });
        cargarYRenderCarro();
        return;
      }
      if (e.target.closest('.btn-sumar') || e.target.closest('.btn-restar')) {
        const delta = e.target.closest('.btn-sumar') ? 1 : -1;
        const nueva = Math.max(1, Number(input.value) + delta);
        await fetch(`/api/tienda/carrito/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ cantidad: nueva }),
        });
        cargarYRenderCarro();
      }
    });

    document.getElementById('lista-carrito').addEventListener('change', async (e) => {
      if (!e.target.classList.contains('input-cantidad')) return;
      const fila = e.target.closest('.fila-carrito');
      const id = decodeURIComponent(fila.dataset.id);
      await fetch(`/api/tienda/carrito/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cantidad: Math.max(1, Number(e.target.value) || 1) }),
      });
      cargarYRenderCarro();
    });

    document.getElementById('form-checkout').addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await fetch('/api/tienda/pedido', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          direccion_envio: {
            direccion: document.getElementById('c-direccion').value.trim(),
            comuna: document.getElementById('c-comuna').value.trim(),
            ciudad: document.getElementById('c-ciudad').value.trim(),
            telefono_contacto: document.getElementById('c-telefono').value.trim(),
            indicaciones: document.getElementById('c-indicaciones').value.trim(),
          },
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        document.getElementById('mensaje-checkout').innerHTML = `<div class="mensaje error">${data.error || 'No se pudo confirmar el pedido'}</div>`;
        return;
      }
      const pedido = await res.json();
      const negocio = await TiendaComun.obtenerNegocio();
      const resumen = pedido.items.map((i) => `${i.cantidad} × ${i.nombre}`).join('\n');
      const mensaje = `Hola, acabo de confirmar el pedido N°${pedido.numero} en la tienda en línea:\n${resumen}\nTotal: ${fmtCLP.format(pedido.total)}\n\nDirección de envío: ${pedido.direccion_envio.direccion}, ${pedido.direccion_envio.comuna}\nTeléfono: ${pedido.direccion_envio.telefono_contacto}\n\nQuedo atento para coordinar el pago y la entrega.`;
      const wa = TiendaComun.linkWhatsapp(negocio.telefono_dueno, mensaje);
      cont.innerHTML = `
        <h1>¡Pedido N°${pedido.numero} confirmado!</h1>
        <div class="card">
          <p>Te dejamos abierto WhatsApp para coordinar el pago y la entrega con nosotros.</p>
          ${wa ? `<a href="${wa}" target="_blank" rel="noopener" class="btn">💬 Continuar por WhatsApp</a>` : ''}
          <a href="/tienda-cuenta.html" class="btn secundario" style="margin-left:10px">Ver mis pedidos</a>
        </div>`;
      TiendaComun.actualizarBadgeCarrito(0);
    });
  }

  cargarYRenderCarro();
})();
