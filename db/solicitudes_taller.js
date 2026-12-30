// Solicitudes de agenda/cotización del taller, enviadas desde el formulario
// público (public/tienda-servicios.html). Es un formulario de contacto, no
// requiere que el cliente tenga cuenta ni haya iniciado sesión — por eso no
// vive en clientes_tienda.js (eso es para cuentas con carro de compra).
//
// Mismo patrón de numeración correlativa que pedidos_tienda/compras_bodega
// (ver db/clientes_tienda.js, db/bodega.js): el id del documento es el
// número correlativo del negocio.
function crearSolicitudesTallerDb(db) {
  const col = (negocioId) => db.collection('negocios').doc(String(negocioId)).collection('solicitudes_taller');

  return {
    async siguienteNumero(negocioId) {
      const snap = await col(negocioId).get();
      let max = 0;
      snap.docs.forEach((d) => {
        const n = Number(d.data().numero) || 0;
        if (n > max) max = n;
      });
      return max + 1;
    },

    async crear(negocioId, numero, datos) {
      await col(negocioId)
        .doc(String(numero))
        .set({ ...datos, numero });
      return numero;
    },

    async listar(negocioId) {
      const snap = await col(negocioId).get();
      return snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.creado_en < b.creado_en ? 1 : -1));
    },
  };
}

module.exports = { crearSolicitudesTallerDb };
