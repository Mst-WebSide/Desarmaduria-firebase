(function () {
  TiendaComun.iniciar('cuenta');

  const cont = document.getElementById('contenido-cuenta');
  const params = new URLSearchParams(location.search);
  const volver = params.get('volver');

  function vistaFormularios() {
    cont.innerHTML = `
      <div class="tabs-cuenta">
        <button type="button" class="tab-cuenta activo" data-tab="ingresar">Iniciar sesión</button>
        <button type="button" class="tab-cuenta" data-tab="registro">Crear cuenta</button>
      </div>

      <div class="card" id="panel-ingresar">
        <h1 style="margin-top:0">Iniciar sesión</h1>
        <p class="subtitulo">Para agregar repuestos al carro y dejar tu dirección de envío.</p>
        <form id="form-ingresar">
          <label for="li-email">Email o usuario</label>
          <input id="li-email" type="text" autocomplete="username" required>
          <p class="subtitulo" style="margin:4px 0 0">Clientes: tu email. Personal del negocio: tu nombre de usuario.</p>
          <label for="li-password">Contraseña</label>
          <input id="li-password" type="password" required>
          <div id="mensaje-ingresar"></div>
          <div style="margin-top:16px"><button class="btn" type="submit" style="width:100%">Ingresar</button></div>
        </form>
      </div>

      <div class="card" id="panel-registro" style="display:none">
        <h1 style="margin-top:0">Crear cuenta</h1>
        <p class="subtitulo">Solo para comprar en la tienda — no es una cuenta de personal del negocio.</p>
        <form id="form-registro">
          <label for="r-nombre">Nombre</label>
          <input id="r-nombre" required>
          <label for="r-email">Email</label>
          <input id="r-email" type="email" required>
          <label for="r-telefono">Teléfono</label>
          <input id="r-telefono" placeholder="+56 9 ___ ___">
          <label for="r-password">Contraseña</label>
          <input id="r-password" type="password" required minlength="6" placeholder="Mínimo 6 caracteres">
          <div id="mensaje-registro"></div>
          <div style="margin-top:16px"><button class="btn" type="submit" style="width:100%">Crear cuenta</button></div>
        </form>
      </div>
    `;

    document.querySelectorAll('.tab-cuenta').forEach((tab) => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.tab-cuenta').forEach((t) => t.classList.remove('activo'));
        tab.classList.add('activo');
        document.getElementById('panel-ingresar').style.display = tab.dataset.tab === 'ingresar' ? 'block' : 'none';
        document.getElementById('panel-registro').style.display = tab.dataset.tab === 'registro' ? 'block' : 'none';
      });
    });

    document.getElementById('form-ingresar').addEventListener('submit', async (e) => {
      e.preventDefault();
      const entrada = document.getElementById('li-email').value.trim();
      const password = document.getElementById('li-password').value;
      // Un solo cuadro sirve para los dos tipos de cuenta: si lo que
      // escribieron tiene "@" es el email de un cliente de la tienda; si no,
      // es el nombre de usuario de alguien del personal (ver /login.html,
      // /api/auth/login — son cuentas y sesiones completamente separadas,
      // esto solo decide a cuál de las dos llamar según lo que se escribió).
      const esPersonal = !entrada.includes('@');
      const res = await fetch(esPersonal ? '/api/auth/login' : '/api/tienda/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(esPersonal ? { usuario: entrada, password } : { email: entrada, password }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        document.getElementById('mensaje-ingresar').innerHTML = `<div class="mensaje error">${data.error || 'No se pudo iniciar sesión'}</div>`;
        return;
      }
      location.href = esPersonal ? '/index.html' : (volver || '/tienda-cuenta.html');
    });

    document.getElementById('form-registro').addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await fetch('/api/tienda/auth/registro', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nombre: document.getElementById('r-nombre').value,
          email: document.getElementById('r-email').value,
          telefono: document.getElementById('r-telefono').value,
          password: document.getElementById('r-password').value,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        document.getElementById('mensaje-registro').innerHTML = `<div class="mensaje error">${data.error || 'No se pudo crear la cuenta'}</div>`;
        return;
      }
      location.href = volver || '/tienda-cuenta.html';
    });
  }

  function filaDireccion(d) {
    if (!d) return '<p class="vacio" style="padding:0; text-align:left">Todavía no tienes una dirección guardada — se pide al confirmar un pedido.</p>';
    return `<p style="margin:0">${d.direccion}, ${d.comuna}${d.ciudad ? `, ${d.ciudad}` : ''}<br>${d.telefono_contacto}${d.indicaciones ? `<br><span class="subtitulo" style="margin:0">${d.indicaciones}</span>` : ''}</p>`;
  }

  async function vistaCuenta(cliente) {
    const pedidos = await fetch('/api/tienda/pedidos').then((r) => (r.ok ? r.json() : []));
    cont.innerHTML = `
      <h1>Mi cuenta</h1>
      <div class="card">
        <h2 style="margin-top:0">${cliente.nombre}</h2>
        <p class="subtitulo" style="margin:0">${cliente.email}${cliente.telefono ? ` · ${cliente.telefono}` : ''}</p>
      </div>
      <div class="card">
        <h2 style="margin-top:0">Dirección de envío</h2>
        ${filaDireccion(cliente.direccion_envio)}
      </div>
      <div class="card">
        <h2 style="margin-top:0">Mis pedidos</h2>
        ${
          pedidos.length === 0
            ? '<p class="vacio">Todavía no has hecho ningún pedido.</p>'
            : `<div class="tabla-scroll"><table>
                <thead><tr><th>N°</th><th>Fecha</th><th>Ítems</th><th>Total</th><th>Estado</th></tr></thead>
                <tbody>${pedidos
                  .map(
                    (p) => `<tr>
                      <td>${p.numero}</td>
                      <td>${new Date(p.creado_en).toLocaleDateString('es-CL')}</td>
                      <td>${p.items.map((i) => `${i.cantidad} × ${i.nombre}`).join(', ')}</td>
                      <td>${fmtCLP.format(p.total)}</td>
                      <td><span class="badge ${p.estado === 'pendiente_confirmacion' ? 'mecanico_lider' : 'completada'}">${p.estado === 'pendiente_confirmacion' ? 'Por confirmar' : p.estado}</span></td>
                    </tr>`
                  )
                  .join('')}</tbody>
              </table></div>`
        }
      </div>
      <div style="display:flex; gap:10px; flex-wrap:wrap">
        <a href="/tienda-carrito.html" class="btn">🛒 Ver mi carro</a>
        <a href="/tienda-catalogo.html" class="btn secundario">Seguir comprando</a>
        <button type="button" class="btn secundario" id="btn-cerrar-sesion-cliente">Cerrar sesión</button>
      </div>
    `;
    document.getElementById('btn-cerrar-sesion-cliente').addEventListener('click', async () => {
      await fetch('/api/tienda/auth/logout', { method: 'POST' });
      location.href = '/tienda.html';
    });
  }

  TiendaComun.obtenerCliente().then((cliente) => {
    if (cliente) vistaCuenta(cliente);
    else vistaFormularios();
  });
})();
