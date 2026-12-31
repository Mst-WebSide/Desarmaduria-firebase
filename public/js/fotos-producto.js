// Modal compartido para subir/editar hasta 3 fotos de un repuesto, usado
// tanto en inventario.html como en bodega.html. Las fotos se comprimen acá
// mismo en el navegador (canvas) antes de enviarse — se guardan como data
// URLs directo en el documento de Firestore, sin depender de Cloud Storage
// ni de ningún servicio externo (ver DISEÑO-FIRESTORE.md). Requiere que
// common.js (fetchJSON, ErpAuth) ya esté cargado en la página.
(function () {
  const MAX_FOTOS = 3;
  const DIMENSION_MAXIMA = 900;
  const CALIDAD_JPEG = 0.72;

  function comprimirImagen(archivo) {
    return new Promise((resolve, reject) => {
      if (!archivo.type.startsWith('image/')) {
        reject(new Error('Elige un archivo de imagen (jpg, png...).'));
        return;
      }
      const lector = new FileReader();
      lector.onerror = () => reject(new Error('No se pudo leer el archivo.'));
      lector.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('El archivo no es una imagen válida.'));
        img.onload = () => {
          let { width, height } = img;
          if (width > DIMENSION_MAXIMA || height > DIMENSION_MAXIMA) {
            if (width >= height) {
              height = Math.round(height * (DIMENSION_MAXIMA / width));
              width = DIMENSION_MAXIMA;
            } else {
              width = Math.round(width * (DIMENSION_MAXIMA / height));
              height = DIMENSION_MAXIMA;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          canvas.getContext('2d').drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', CALIDAD_JPEG));
        };
        img.src = lector.result;
      };
      lector.readAsDataURL(archivo);
    });
  }

  function renderGrid(overlay, fotos) {
    const grid = overlay.querySelector('.fotos-grid');
    let html = '';
    for (let i = 0; i < MAX_FOTOS; i++) {
      if (fotos[i]) {
        html += `
          <div class="foto-slot">
            <img src="${fotos[i]}" alt="Foto ${i + 1}">
            <button type="button" class="quitar-foto" data-i="${i}" aria-label="Quitar esta foto">✕</button>
          </div>`;
      } else if (i === fotos.length) {
        html += `<button type="button" class="foto-slot vacio agregar-foto" data-i="${i}">+<br>Agregar foto</button>`;
      } else {
        html += `<div class="foto-slot vacio inerte"></div>`;
      }
    }
    grid.innerHTML = html;
    grid.querySelectorAll('.agregar-foto').forEach((btn) => {
      btn.addEventListener('click', () => overlay.querySelector('.modal-fotos-input').click());
    });
    grid.querySelectorAll('.quitar-foto').forEach((btn) => {
      btn.addEventListener('click', () => {
        fotos.splice(Number(btn.dataset.i), 1);
        renderGrid(overlay, fotos);
      });
    });
  }

  function abrirModal({ item, endpoint, onGuardado }) {
    const fotos = Array.isArray(item.fotos) ? item.fotos.slice(0, MAX_FOTOS) : [];

    const overlay = document.createElement('div');
    overlay.className = 'modal-fotos-overlay';
    overlay.innerHTML = `
      <div class="modal-fotos-card" role="dialog" aria-modal="true">
        <div class="modal-fotos-header">
          <h3>Fotos de "${item.nombre}"</h3>
          <button type="button" class="modal-fotos-cerrar" aria-label="Cerrar">✕</button>
        </div>
        <p class="subtitulo" style="margin-top:-6px">Hasta 3 fotos. Se comprimen automáticamente para no ocupar mucho espacio.</p>
        <div class="fotos-grid"></div>
        <div class="modal-fotos-mensaje"></div>
        <div class="modal-fotos-acciones">
          <button type="button" class="btn secundario modal-fotos-cancelar">Cancelar</button>
          <button type="button" class="btn modal-fotos-guardar">Guardar fotos</button>
        </div>
      </div>
      <input type="file" accept="image/*" class="modal-fotos-input" style="display:none">`;
    document.body.appendChild(overlay);
    renderGrid(overlay, fotos);

    const cerrar = () => overlay.remove();
    overlay.querySelector('.modal-fotos-cerrar').addEventListener('click', cerrar);
    overlay.querySelector('.modal-fotos-cancelar').addEventListener('click', cerrar);
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) cerrar();
    });
    document.addEventListener('keydown', function escCierra(e) {
      if (e.key === 'Escape') {
        cerrar();
        document.removeEventListener('keydown', escCierra);
      }
    });

    const mensaje = overlay.querySelector('.modal-fotos-mensaje');
    const input = overlay.querySelector('.modal-fotos-input');
    input.addEventListener('change', async () => {
      const archivo = input.files[0];
      input.value = '';
      if (!archivo) return;
      mensaje.innerHTML = '<div class="mensaje info">Procesando imagen...</div>';
      try {
        const dataUrl = await comprimirImagen(archivo);
        fotos[fotos.length] = dataUrl;
        mensaje.innerHTML = '';
        renderGrid(overlay, fotos);
      } catch (e) {
        mensaje.innerHTML = `<div class="mensaje error">${e.message}</div>`;
      }
    });

    overlay.querySelector('.modal-fotos-guardar').addEventListener('click', async () => {
      const btnGuardar = overlay.querySelector('.modal-fotos-guardar');
      btnGuardar.disabled = true;
      try {
        await fetchJSON(`${endpoint}/${item.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fotos }),
        });
        cerrar();
        if (typeof ErpAuth !== 'undefined' && ErpAuth.toast) ErpAuth.toast('Fotos guardadas.', 'exito');
        if (onGuardado) onGuardado();
      } catch (e) {
        mensaje.innerHTML = `<div class="mensaje error">${e.message || 'No se pudieron guardar las fotos.'}</div>`;
      } finally {
        btnGuardar.disabled = false;
      }
    });
  }

  window.FotosProducto = { abrirModal };
})();
