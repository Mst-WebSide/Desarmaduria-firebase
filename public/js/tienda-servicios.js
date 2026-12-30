(function () {
  // Debe coincidir con SERVICIOS_TALLER en server.js.
  const SERVICIOS = [
    ['Cambio de neumáticos', '🛞'],
    ['Cambio de pastillas o discos de freno', '🛑'],
    ['Cambio de batería', '🔋'],
    ['Cambio de aceite y filtros', '🧴'],
    ['Alineación y balanceo', '🎯'],
    ['Diagnóstico general', '🔍'],
    ['Mantención preventiva', '🛠️'],
    ['Reparación mayor (motor / transmisión)', '⚙️'],
    ['Otro', '✏️'],
  ];

  TiendaComun.iniciar('servicios');

  document.getElementById('opciones-servicio').innerHTML = SERVICIOS.map(
    ([s, icono], i) => `
      <label class="chip-servicio" id="chip-${i}">
        <input type="checkbox" name="servicio" value="${s}" id="serv-${i}">
        <span class="chip-icono">${icono}</span>
        <span>${s}</span>
      </label>`
  ).join('');

  // El resto del formulario (nombre, teléfono, correo, vehículo, notas y el
  // botón de enviar) se mantiene oculto hasta que el cliente marque al menos
  // un servicio — así primero elige qué necesita y recién ahí completa sus datos.
  const datosContacto = document.getElementById('datos-contacto-cotizar');

  function actualizarDespliegue() {
    const algunoMarcado = document.querySelectorAll('#opciones-servicio input:checked').length > 0;
    datosContacto.classList.toggle('oculto', !algunoMarcado);
    if (algunoMarcado) {
      document.getElementById('error-servicios').style.display = 'none';
    }
  }

  document.getElementById('opciones-servicio').addEventListener('change', (e) => {
    const checkbox = e.target;
    const chip = checkbox.closest('.chip-servicio');
    if (chip) chip.classList.toggle('seleccionado', checkbox.checked);
    actualizarDespliegue();
  });

  // Las 3 fichas de "Diagnóstico / Cambio de piezas / Mantención preventiva"
  // también son botones: al tocarlas se despliega el formulario, y si la
  // ficha tiene un servicio equivalente entre las opciones (ver data-servicio
  // en el HTML) ese chip queda marcado automáticamente.
  document.querySelectorAll('.servicio-fila-boton').forEach((boton) => {
    boton.addEventListener('click', () => {
      const valorServicio = boton.dataset.servicio;
      if (valorServicio) {
        const idx = SERVICIOS.findIndex(([s]) => s === valorServicio);
        if (idx >= 0) {
          const checkbox = document.getElementById(`serv-${idx}`);
          if (checkbox && !checkbox.checked) {
            checkbox.checked = true;
            document.getElementById(`chip-${idx}`).classList.add('seleccionado');
          }
        }
      }
      datosContacto.classList.remove('oculto');
      document.getElementById('error-servicios').style.display = 'none';
      datosContacto.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  document.getElementById('form-cotizar').addEventListener('submit', async (e) => {
    e.preventDefault();
    const nombre = document.getElementById('f-nombre').value.trim();
    const telefono = document.getElementById('f-telefono').value.trim();
    const correo = document.getElementById('f-correo').value.trim();
    const vehiculo = document.getElementById('f-vehiculo').value.trim();
    const detalle = document.getElementById('f-detalle').value.trim();
    const servicios = [...document.querySelectorAll('#opciones-servicio input:checked')].map((cb) => cb.value);

    const errorServicios = document.getElementById('error-servicios');
    if (servicios.length === 0) {
      errorServicios.style.display = '';
      errorServicios.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    errorServicios.style.display = 'none';

    // Guarda la solicitud en el sistema (además de abrir WhatsApp) para que el
    // dato de contacto no se pierda si el cliente no llega a enviar el WhatsApp.
    try {
      const r = await fetch('/api/tienda/solicitud-servicio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nombre, telefono, correo, vehiculo, servicios, notas: detalle }),
      });
      if (!r.ok) {
        const err = await r.json().catch(() => ({}));
        ErpAuth.toast(err.error || 'Revisa los datos del formulario.', 'error');
        return;
      }
    } catch (err) {
      // Si falla el guardado igual dejamos que el cliente nos escriba por WhatsApp.
      console.error('No se pudo guardar la solicitud de servicio', err);
    }

    const mensaje = [
      `Hola, quiero cotizar/agendar un servicio del taller:`,
      `Nombre: ${nombre}`,
      `Teléfono de contacto: ${telefono}`,
      `Correo: ${correo}`,
      `Vehículo: ${vehiculo}`,
      `Servicios: ${servicios.join(', ')}`,
      `Notas: ${detalle}`,
    ]
      .filter(Boolean)
      .join('\n');

    const negocio = await TiendaComun.obtenerNegocio();
    const wa = TiendaComun.linkWhatsapp(negocio.telefono_dueno, mensaje);
    if (!wa) {
      ErpAuth.toast('Guardamos tu solicitud. No pudimos abrir WhatsApp — intenta llamarnos directamente.', 'error');
      return;
    }
    window.open(wa, '_blank');
    ErpAuth.toast('¡Listo! Guardamos tus datos y te contactaremos a la brevedad.', 'exito');
  });
})();
