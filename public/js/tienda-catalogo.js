(function () {
  // Debe coincidir con CATEGORIAS_REPUESTO en server.js.
  const CATEGORIAS = ['Motor', 'Tren delantero', 'Tren trasero', 'Transmisión', 'Cardán delantero', 'Cardán trasero', 'Frenos', 'Eléctrico', 'Carrocería', 'Interior', 'Neumáticos', 'Otro'];

  TiendaComun.iniciar('catalogo');

  let todos = [];
  const params = new URLSearchParams(location.search);
  const filtro = {
    q: params.get('q') || '',
    categorias: new Set(params.get('categoria') ? [params.get('categoria')] : []),
    marca: params.get('marca') || '',
    modelo: params.get('modelo') || '',
  };

  document.getElementById('buscar-catalogo').value = filtro.q;

  function aplicarFiltros() {
    const qLower = filtro.q.trim().toLowerCase();
    let data = todos;
    if (qLower) {
      data = data.filter(
        (p) =>
          p.nombre.toLowerCase().includes(qLower) ||
          (p.codigo || '').toLowerCase().includes(qLower) ||
          (p.vehiculo_marca || '').toLowerCase().includes(qLower) ||
          (p.vehiculo_modelo || '').toLowerCase().includes(qLower)
      );
    }
    if (filtro.categorias.size) data = data.filter((p) => filtro.categorias.has(p.categoria));
    if (filtro.marca) data = data.filter((p) => p.vehiculo_marca === filtro.marca);
    if (filtro.modelo) data = data.filter((p) => p.vehiculo_modelo === filtro.modelo);

    const cont = document.getElementById('grilla-catalogo');
    document.getElementById('contador-resultados').textContent = `${data.length} repuesto${data.length === 1 ? '' : 's'} encontrado${data.length === 1 ? '' : 's'}`;
    cont.innerHTML = data.length
      ? data.map(tarjetaProducto).join('')
      : '<div class="vacio-tienda" style="grid-column:1/-1">No encontramos repuestos con esos filtros.<br>Prueba sacando algún filtro, o <a href="javascript:void(0)" id="link-whatsapp-vacio">consúltanos por WhatsApp</a>.</div>';

    const linkVacio = document.getElementById('link-whatsapp-vacio');
    if (linkVacio) {
      TiendaComun.obtenerNegocio().then((negocio) => {
        const wa = TiendaComun.linkWhatsapp(negocio.telefono_dueno, `Hola, busco "${filtro.q || 'un repuesto'}" y no lo encontré en la tienda en línea. ¿Lo tienen?`);
        if (wa) linkVacio.addEventListener('click', () => window.open(wa, '_blank'));
      });
    }
  }

  function renderFiltrosCategoria() {
    document.getElementById('filtros-categoria').innerHTML = CATEGORIAS.map(
      (c) => `<label><input type="checkbox" value="${c}" ${filtro.categorias.has(c) ? 'checked' : ''}> ${c}</label>`
    ).join('');
    document.querySelectorAll('#filtros-categoria input').forEach((cb) => {
      cb.addEventListener('change', () => {
        cb.checked ? filtro.categorias.add(cb.value) : filtro.categorias.delete(cb.value);
        aplicarFiltros();
      });
    });
  }

  // marca -> Set(modelos) con repuestos disponibles, derivado de los datos reales.
  let marcaModelos = new Map();

  function renderSelectorVehiculo() {
    const selectMarca = document.getElementById('select-marca-vehiculo');
    const selectModelo = document.getElementById('select-modelo-vehiculo');
    const ayuda = document.getElementById('ayuda-filtro-vehiculo');
    const marcas = [...marcaModelos.keys()].sort();

    if (!marcas.length) {
      selectMarca.innerHTML = '<option value="">No hay vehículos cargados aún</option>';
      selectMarca.disabled = true;
      ayuda.textContent = 'Por ahora no tenemos repuestos de desarme asociados a un vehículo específico.';
      return;
    }

    selectMarca.innerHTML =
      '<option value="">Todas las marcas</option>' +
      marcas.map((m) => `<option value="${m}" ${filtro.marca === m ? 'selected' : ''}>${m}</option>`).join('');

    function poblarModelos(marca, modeloSeleccionado) {
      const modelos = marca ? [...(marcaModelos.get(marca) || [])].sort() : [];
      selectModelo.disabled = !marca;
      selectModelo.innerHTML =
        '<option value="">Todos los modelos</option>' +
        modelos.map((mo) => `<option value="${mo}" ${modeloSeleccionado === mo ? 'selected' : ''}>${mo}</option>`).join('');
      ayuda.textContent = marca
        ? `${modelos.length} modelo${modelos.length === 1 ? '' : 's'} de ${marca} con repuestos disponibles.`
        : 'Elige primero la marca para ver los modelos con repuestos disponibles.';
    }

    poblarModelos(filtro.marca, filtro.modelo);

    selectMarca.addEventListener('change', () => {
      filtro.marca = selectMarca.value;
      filtro.modelo = '';
      poblarModelos(filtro.marca, '');
      aplicarFiltros();
    });
    selectModelo.addEventListener('change', () => {
      filtro.modelo = selectModelo.value;
      aplicarFiltros();
    });
  }

  document.getElementById('form-buscar-catalogo').addEventListener('submit', (e) => {
    e.preventDefault();
    filtro.q = document.getElementById('buscar-catalogo').value;
    aplicarFiltros();
  });

  renderFiltrosCategoria();

  fetch('/api/tienda/repuestos')
    .then((r) => r.json())
    .then((data) => {
      todos = data;
      marcaModelos = new Map();
      data.forEach((p) => {
        if (!p.vehiculo_marca || !p.vehiculo_modelo) return;
        if (!marcaModelos.has(p.vehiculo_marca)) marcaModelos.set(p.vehiculo_marca, new Set());
        marcaModelos.get(p.vehiculo_marca).add(p.vehiculo_modelo);
      });
      renderSelectorVehiculo();
      aplicarFiltros();
    })
    .catch(() => {
      document.getElementById('grilla-catalogo').innerHTML = '<div class="vacio-tienda" style="grid-column:1/-1">No se pudo cargar el catálogo justo ahora. Intenta recargar la página.</div>';
    });
})();
