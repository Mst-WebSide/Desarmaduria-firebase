// Acceso a las cuentas de clientes de la TIENDA PÚBLICA (distinto de
// /usuarios, que son las cuentas del personal del negocio — admin,
// mecánico, vendedor). Un cliente se registra solo, desde
// public/tienda-cuenta.html, para poder usar el carro de compra.
//
// Mismo patrón que db/usuarios.js: el id del documento es el propio email
// (en minúsculas) en vez de un id autoincremental, así el login y el
// registro son un solo .doc(email).get() sin consultas. El carro de compra
// se guarda embebido como array en el propio documento del cliente (no una
// subcolección aparte) porque siempre se lee/escribe junto con el cliente —
// mismo criterio que "items" en /negocios/{id}/ventas (ver DISEÑO-FIRESTORE.md).
function crearClientesTiendaDb(db) {
  const clientesCol = (negocioId) => db.collection('negocios').doc(String(negocioId)).collection('clientes_tienda');
  const sesionesCol = () => db.collection('sesiones_clientes_tienda');
  const pedidosCol = (negocioId) => db.collection('negocios').doc(String(negocioId)).collection('pedidos_tienda');

  function filaDesdeSnap(snap) {
    if (!snap.exists) return null;
    return { id: snap.id, email: snap.id, ...snap.data() };
  }

  return {
    async obtenerPorEmail(negocioId, email) {
      const snap = await clientesCol(negocioId).doc(email).get();
      return filaDesdeSnap(snap);
    },

    async crear(negocioId, email, datos) {
      await clientesCol(negocioId).doc(email).set(datos);
      return email;
    },

    async actualizar(negocioId, email, cambios) {
      await clientesCol(negocioId).doc(email).update(cambios);
    },

    // ---- sesiones (token global, no depende del negocio para leerlo) ----
    async crearSesion(token, datos) {
      await sesionesCol().doc(token).set(datos);
    },
    async obtenerSesion(token) {
      const snap = await sesionesCol().doc(token).get();
      return snap.exists ? snap.data() : null;
    },
    async borrarSesion(token) {
      await sesionesCol().doc(token).delete();
    },

    // ---- pedidos_tienda: numeración correlativa por negocio, igual que
    // compras_bodega/vehiculos (ver db/bodega.js, db/vehiculos.js) ----
    async siguienteNumeroPedido(negocioId) {
      const snap = await pedidosCol(negocioId).get();
      let max = 0;
      snap.docs.forEach((d) => {
        const n = Number(d.data().numero) || 0;
        if (n > max) max = n;
      });
      return max + 1;
    },

    async crearPedido(negocioId, numero, datos) {
      await pedidosCol(negocioId)
        .doc(String(numero))
        .set({ ...datos, numero });
      return numero;
    },

    async listarPedidosDeCliente(negocioId, clienteEmail) {
      const snap = await pedidosCol(negocioId).where('cliente_email', '==', clienteEmail).get();
      return snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.creado_en < b.creado_en ? 1 : -1));
    },
  };
}

module.exports = { crearClientesTiendaDb };
