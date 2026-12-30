// Barra superior, pie de página y helpers compartidos por las páginas
// públicas de la tienda (tienda.html, tienda-catalogo.html,
// tienda-repuesto.html, tienda-servicios.html). No requiere sesión — a
// diferencia de common.js (ErpAuth), nada de acá redirige a /login.html.
//
// Cada página solo necesita:
//   <div id="tienda-topbar"></div>
//   ...
//   <div id="tienda-footer"></div>
//   <script src="/js/common.js"></script>      (reutiliza fmtCLP y toast)
//   <script src="/js/tienda-common.js"></script>
//   <script>TiendaComun.iniciar('catalogo');</script>  <- nombre de la página activa
const TiendaComun = (function () {
  const NAV = [
    { href: '/tienda.html', label: 'Inicio', clave: 'inicio' },
    { href: '/tienda-catalogo.html', label: 'Catálogo', clave: 'catalogo' },
    { href: '/tienda-servicios.html', label: 'Servicios del taller', clave: 'servicios' },
  ];

  let negocioCache = null;

  async function obtenerNegocio() {
    if (negocioCache) return negocioCache;
    try {
      const res = await fetch('/api/tienda/negocio');
      if (!res.ok) throw new Error('No se pudo cargar el negocio');
      negocioCache = await res.json();
    } catch (e) {
      // La tienda igual debe poder mostrar el catálogo aunque este dato
      // puntual falle (ej. el negocio aún no tiene datos de contacto
      // cargados) — se usan valores por defecto en vez de romper la página.
      negocioCache = { nombre: 'Desarmaduría Quillota', direccion: null, telefono_dueno: null, email_contacto: null };
    }
    return negocioCache;
  }

  // Cuenta de CLIENTE de la tienda (distinta de la sesión de personal del
  // ERP, ver server.js). null si no hay sesión — nunca lanza error, para que
  // cualquier página pueda preguntar "¿hay alguien logueado?" sin try/catch.
  async function obtenerCliente() {
    const res = await fetch('/api/tienda/auth/me');
    return res.ok ? res.json() : null;
  }

  async function obtenerResumenCarrito() {
    const res = await fetch('/api/tienda/carrito');
    if (!res.ok) return { items: [], total: 0, cantidad_items: 0 };
    return res.json();
  }

  function volverAIniciarUrl() {
    return `/tienda-cuenta.html?volver=${encodeURIComponent(location.pathname + location.search)}`;
  }

  // Agrega un repuesto al carro — si no hay sesión de cliente, en vez de
  // fallar silenciosamente manda a iniciar sesión (y vuelve a esta misma
  // página después, vía "volver"). Pensado para los botones "Agregar al
  // carro" de la grilla y la ficha de producto.
  async function agregarAlCarro(idRepuesto, cantidad) {
    const cliente = await obtenerCliente();
    if (!cliente) {
      location.href = volverAIniciarUrl();
      return null;
    }
    const res = await fetch('/api/tienda/carrito', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: idRepuesto, cantidad: cantidad || 1 }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      ErpAuth.toast(data.error || 'No se pudo agregar al carro', 'error');
      return null;
    }
    const carrito = await res.json();
    actualizarBadgeCarrito(carrito.cantidad_items);
    ErpAuth.toast('Se agregó al carro', 'exito');
    return carrito;
  }

  function actualizarBadgeCarrito(cantidad) {
    const badge = document.getElementById('badge-carrito');
    if (!badge) return;
    badge.textContent = cantidad > 0 ? String(cantidad) : '';
    badge.style.display = cantidad > 0 ? 'inline-flex' : 'none';
  }

  // Deja solo dígitos y antepone el código de país (56 = Chile) si hace
  // falta, para armar un link wa.me válido a partir de un teléfono guardado
  // en cualquier formato ("+56 9 1234 5678", "912345678", etc.).
  function telefonoWhatsapp(telefono) {
    if (!telefono) return null;
    let digitos = telefono.replace(/\D/g, '');
    if (digitos.startsWith('0')) digitos = digitos.slice(1);
    if (!digitos.startsWith('56')) digitos = '56' + digitos;
    return digitos;
  }

  function linkWhatsapp(telefono, mensaje) {
    const numero = telefonoWhatsapp(telefono);
    const texto = encodeURIComponent(mensaje || '');
    return numero ? `https://wa.me/${numero}?text=${texto}` : null;
  }

  async function construirTopbar(negocio, paginaActiva) {
    const contenedor = document.getElementById('tienda-topbar');
    if (!contenedor) return;
    const cliente = await obtenerCliente();
    const cuentaHtml = cliente
      ? `<a href="/tienda-cuenta.html" class="cuenta-tienda">👤 ${cliente.nombre.split(' ')[0]}</a>
         <a href="/tienda-carrito.html" class="cuenta-tienda carrito-link">🛒 Carro<span id="badge-carrito" class="badge-carrito" style="display:none"></span></a>`
      : `<a href="/tienda-cuenta.html" class="btn btn-cuenta-topbar">👤 Ingresar / Registrarse</a>`;

    contenedor.innerHTML = `
      <header class="topbar-tienda">
        <a href="/tienda.html" class="marca-tienda">
          <img src="/img/logo.png" alt="${negocio.nombre}" class="logo-tienda">
          <span>${negocio.nombre}</span>
        </a>
        <nav class="nav-tienda">
          ${NAV.map((n) => `<a href="${n.href}" class="${n.clave === paginaActiva ? 'activo' : ''}">${n.label}</a>`).join('')}
        </nav>
        <div class="cuenta-tienda-grupo">${cuentaHtml}</div>
      </header>
    `;

    if (cliente) {
      const resumen = await obtenerResumenCarrito();
      actualizarBadgeCarrito(resumen.cantidad_items);
    }
  }

  function construirFooter(negocio) {
    const contenedor = document.getElementById('tienda-footer');
    if (!contenedor) return;
    const wa = linkWhatsapp(negocio.telefono_dueno, 'Hola, tengo una consulta.');
    contenedor.innerHTML = `
      <footer class="footer-tienda">
        <div class="footer-tienda-grid">
          <div>
            <h4>${negocio.nombre}</h4>
            ${negocio.direccion ? `<p>${negocio.direccion}</p>` : ''}
          </div>
          <div>
            <h4>Contacto</h4>
            ${negocio.telefono_dueno ? `<p>${negocio.telefono_dueno}</p>` : ''}
            ${negocio.email_contacto ? `<p>${negocio.email_contacto}</p>` : ''}
            ${wa ? `<p><a href="${wa}" target="_blank" rel="noopener">Escríbenos por WhatsApp</a></p>` : ''}
          </div>
          <div>
            <h4>Importante</h4>
            <p>El pago y el retiro de los repuestos se coordinan directamente por WhatsApp. El precio y disponibilidad pueden variar según el estado real de la pieza al momento del retiro.</p>
          </div>
        </div>
        <div class="footer-tienda-legal">© ${new Date().getFullYear()} ${negocio.nombre}</div>
      </footer>
    `;
  }

  async function iniciar(paginaActiva) {
    const negocio = await obtenerNegocio();
    await construirTopbar(negocio, paginaActiva);
    construirFooter(negocio);
    return negocio;
  }

  return {
    iniciar,
    obtenerNegocio,
    obtenerCliente,
    obtenerResumenCarrito,
    agregarAlCarro,
    actualizarBadgeCarrito,
    volverAIniciarUrl,
    linkWhatsapp,
    telefonoWhatsapp,
  };
})();
