(function () {
  // Debe coincidir con CATEGORIAS_REPUESTO en server.js.
  const CATEGORIAS = ['Motor', 'Tren delantero', 'Tren trasero', 'Transmisión', 'Cardán delantero', 'Cardán trasero', 'Frenos', 'Eléctrico', 'Carrocería', 'Interior', 'Neumáticos', 'Otro'];
  const ICONOS = { Motor: '⚙️', 'Tren delantero': '🔩', 'Tren trasero': '🔩', Transmisión: '⚙️', 'Cardán delantero': '🔧', 'Cardán trasero': '🔧', Frenos: '🛑', Eléctrico: '🔌', Carrocería: '🚗', Interior: '💺', Neumáticos: '🛞', Otro: '📦' };

  TiendaComun.iniciar('inicio');

  document.getElementById('categorias-rapidas').innerHTML = CATEGORIAS.map(
    (c) => `<a class="categoria-tile" href="/tienda-catalogo.html?categoria=${encodeURIComponent(c)}">${ICONOS[c] || '📦'}<br>${c}</a>`
  ).join('');

  document.getElementById('form-buscar-home').addEventListener('submit', (e) => {
    e.preventDefault();
    const q = document.getElementById('buscar-home').value.trim();
    location.href = `/tienda-catalogo.html${q ? `?q=${encodeURIComponent(q)}` : ''}`;
  });

  fetch('/api/tienda/repuestos')
    .then((r) => r.json())
    .then((data) => {
      const recientes = [...data]
        .sort((a, b) => (b.fecha_ingreso || '').localeCompare(a.fecha_ingreso || ''))
        .slice(0, 8);
      const cont = document.getElementById('grilla-recientes');
      if (recientes.length === 0) {
        cont.innerHTML = '<p class="vacio">Por ahora no hay repuestos cargados en la tienda — vuelve pronto.</p>';
        return;
      }
      cont.innerHTML = recientes.map(tarjetaProducto).join('');
    })
    .catch(() => {
      document.getElementById('grilla-recientes').innerHTML = '<p class="vacio">No se pudo cargar el catálogo justo ahora. Intenta recargar la página.</p>';
    });
})();
