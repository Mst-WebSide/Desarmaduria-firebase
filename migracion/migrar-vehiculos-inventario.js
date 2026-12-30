// Migración parcial: solo negocio (necesario para que la app funcione),
// vehículos e inventario. A propósito NO migra usuarios (ya se dejó uno solo,
// "leandro", con dejar-un-admin.js), ni ventas, taller, auditoría, chats,
// catálogo, repisas o bodega — esos quedan vacíos y se van a ir generando de
// nuevo con el uso normal del sistema.
//
// Uso:
//   $env:GOOGLE_APPLICATION_CREDENTIALS = "C:\Users\lucas\Downloads\desarmaduria-quillota-firebase-adminsdk-fbsvc-e3f627b55c.json"
//   node migracion/migrar-vehiculos-inventario.js "C:\Users\lucas\Proyectos\desarmaduria-erp-v7\db\desarmaduria.db"
//
// Si ya existe el negocio "1" y quieres volver a correrlo igual (por ejemplo
// porque cambiaste algo en el Excel/SQLite viejo), agrega --forzar al final.
require('dotenv').config({ quiet: true });
const { DatabaseSync } = require('node:sqlite');
const { initializeApp, getApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { crearNegociosDb } = require('../db/negocios');
const { crearVehiculosDb } = require('../db/vehiculos');
const { crearInventarioDb } = require('../db/inventario');

const NEGOCIO_ID = 1; // Desarmadur\u00eda Quillota (el mismo id que en el SQLite viejo)

function abrirSqlite(ruta) {
  const conexion = new DatabaseSync(ruta, { readOnly: true });
  return {
    todos(sql, ...params) {
      return conexion.prepare(sql).all(...params);
    },
    uno(sql, ...params) {
      return conexion.prepare(sql).get(...params);
    },
    cerrar() {
      conexion.close();
    },
  };
}

async function main() {
  const rutaSqlite = process.argv[2];
  if (!rutaSqlite) {
    console.error('Uso: node migracion/migrar-vehiculos-inventario.js <ruta-al-archivo-.sqlite> [--forzar]');
    process.exit(1);
  }
  const forzar = process.argv.includes('--forzar');

  initializeApp();
  const db = getFirestore();
  console.log(`Migrando vehículos e inventario desde "${rutaSqlite}" al proyecto Firebase (${getApp().options.projectId || 'sin projectId explícito'})...`);

  const negociosDb = crearNegociosDb(db);
  const vehiculosDb = crearVehiculosDb(db);
  const inventarioDb = crearInventarioDb(db);
  const sqlite = abrirSqlite(rutaSqlite);

  try {
    const yaExiste = await negociosDb.obtenerPorId(NEGOCIO_ID);
    if (yaExiste && !forzar) {
      console.error(`El negocio ${NEGOCIO_ID} ("${yaExiste.nombre}") ya existe en el destino. Si quieres volver a migrar vehículos e inventario igual, agrega --forzar al final del comando.`);
      process.exit(1);
    }

    // ---- negocio (necesario para que el sistema funcione: nombre en la
    // barra superior, y todo se consulta por negocio_id) ----
    const n = sqlite.uno('SELECT * FROM negocios WHERE id = ?', NEGOCIO_ID);
    if (!n) throw new Error(`No existe el negocio ${NEGOCIO_ID} en el origen`);
    await negociosDb.crear(String(n.id), {
      nombre: n.nombre,
      rut: n.rut,
      telefono_dueno: n.telefono_dueno,
      email_contacto: n.email_contacto,
      direccion: n.direccion,
      plan: n.plan,
      activo: n.activo,
      creado_en: n.creado_en,
    });
    console.log(`Negocio migrado: ${n.nombre}`);

    // ---- vehículos ----
    const vehiculoNumeroPorSqlId = new Map();
    const vehiculos = sqlite.todos('SELECT * FROM vehiculos WHERE negocio_id = ?', NEGOCIO_ID);
    for (const v of vehiculos) {
      await vehiculosDb.crear(String(NEGOCIO_ID), v.numero, {
        patente: v.patente,
        marca: v.marca,
        modelo: v.modelo,
        anio: v.anio,
        color: v.color,
        kilometraje: v.kilometraje,
        estado: v.estado,
        origen: v.origen,
        observaciones: v.observaciones,
        costo_compra: v.costo_compra,
        valor_motor_referencia: v.valor_motor_referencia,
        fecha_ingreso: v.fecha_ingreso,
      });
      vehiculoNumeroPorSqlId.set(v.id, String(v.numero));
    }
    console.log(`${vehiculos.length} vehículo(s) migrados.`);

    // ---- inventario (sin fotos, por decisión del usuario) ----
    const items = sqlite.todos('SELECT * FROM inventario WHERE negocio_id = ?', NEGOCIO_ID);
    for (const it of items) {
      await inventarioDb.crear(String(NEGOCIO_ID), {
        vehiculo_id: it.vehiculo_id ? vehiculoNumeroPorSqlId.get(it.vehiculo_id) || null : null,
        codigo: it.codigo,
        nombre: it.nombre,
        categoria: it.categoria,
        cantidad_disponible: it.cantidad_disponible,
        cantidad_minima: it.cantidad_minima,
        precio_venta: it.precio_venta,
        costo_unitario: it.costo_unitario,
        ubicacion: it.ubicacion,
        fecha_ingreso: it.fecha_ingreso,
        activo: it.activo,
      });
    }
    console.log(`${items.length} repuesto(s) de inventario migrados.`);

    console.log('\nListo. No se tocaron usuarios, ventas, taller, auditoría, catálogo, bodega ni chats a propósito.');
  } finally {
    sqlite.cerrar();
  }
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error('Error en la migración:', e.message);
    process.exit(1);
  });
