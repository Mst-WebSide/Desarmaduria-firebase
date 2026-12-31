// Prueba de extremo a extremo de las fotos de producto (hasta 3 por
// repuesto, en Inventario e Inventario Bodega) — ver MAX_FOTOS_PRODUCTO en
// server.js y DISEÑO-FIRESTORE.md.
const assert = require('assert');
const { FirestoreFalso, FieldValue } = require('./fake-firestore');
const auth = require('../auth');

const PUERTO = 3473;
process.env.PORT = String(PUERTO);
const BASE = `http://localhost:${PUERTO}`;

function cookieDe(res) {
  const set = res.headers.get('set-cookie');
  return set ? set.split(';')[0] : null;
}

// Un "data URL" válido chico (no hace falta que sea una imagen real para
// probar la validación del servidor, solo que empiece como una).
const FOTO_OK = (n) => `data:image/jpeg;base64,${'A'.repeat(n)}`;

(async () => {
  const db = new FirestoreFalso();
  await db.collection('negocios').doc('1').set({ nombre: 'Desarmaduría Quillota', activo: 1 });
  const { hash, salt } = auth.hashPassword('desarme2026');
  await db.collection('usuarios').doc('mbulon').set({ negocio_id: '1', nombre: 'Marta Bulón', password_hash: hash, salt, rol: 'admin', activo: 1, debe_cambiar_password: 0, creado_en: new Date().toISOString() });

  const server = require('../server');
  await server.iniciar(db, FieldValue);

  let r = await fetch(`${BASE}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario: 'mbulon', password: 'desarme2026' }) });
  const cookie = cookieDe(r);
  const headers = { 'Content-Type': 'application/json', Cookie: cookie };

  // ---- Inventario: crear con fotos válidas ----
  r = await fetch(`${BASE}/api/inventario`, { method: 'POST', headers, body: JSON.stringify({ nombre: 'Alternador', precio_venta: 38000, fotos: [FOTO_OK(100), FOTO_OK(100)] }) });
  assert.strictEqual(r.status, 201);
  const item1 = await r.json();
  assert.strictEqual(item1.fotos.length, 2);

  // ---- Inventario: crear sin fotos (debe quedar array vacío, no falla) ----
  r = await fetch(`${BASE}/api/inventario`, { method: 'POST', headers, body: JSON.stringify({ nombre: 'Correa genérica', precio_venta: 8000 }) });
  assert.strictEqual(r.status, 201);
  const item2 = await r.json();
  assert.deepStrictEqual(item2.fotos, []);

  // ---- Inventario: rechaza más de 3 fotos ----
  r = await fetch(`${BASE}/api/inventario`, { method: 'POST', headers, body: JSON.stringify({ nombre: 'Radiador', precio_venta: 42000, fotos: [FOTO_OK(10), FOTO_OK(10), FOTO_OK(10), FOTO_OK(10)] }) });
  assert.strictEqual(r.status, 400);

  // ---- Inventario: rechaza una foto que no es un data URL de imagen ----
  r = await fetch(`${BASE}/api/inventario`, { method: 'POST', headers, body: JSON.stringify({ nombre: 'Radiador', precio_venta: 42000, fotos: ['no-es-una-imagen'] }) });
  assert.strictEqual(r.status, 400);

  // ---- Inventario: rechaza una foto demasiado pesada ----
  r = await fetch(`${BASE}/api/inventario`, { method: 'POST', headers, body: JSON.stringify({ nombre: 'Radiador', precio_venta: 42000, fotos: [FOTO_OK(300000)] }) });
  assert.strictEqual(r.status, 400);

  // ---- Inventario: PATCH actualiza las fotos de un repuesto existente ----
  r = await fetch(`${BASE}/api/inventario/${item2.id}`, { method: 'PATCH', headers, body: JSON.stringify({ fotos: [FOTO_OK(50)] }) });
  assert.strictEqual(r.status, 200);
  r = await fetch(`${BASE}/api/inventario/${item2.id}`, { headers: { Cookie: cookie } });
  const item2Actualizado = await r.json();
  assert.strictEqual(item2Actualizado.fotos.length, 1);

  // ---- Bodega: mismo comportamiento ----
  r = await fetch(`${BASE}/api/bodega/inventario`, { method: 'POST', headers, body: JSON.stringify({ nombre: 'Batería 12V', precio_venta: 45000, fotos: [FOTO_OK(100), FOTO_OK(100), FOTO_OK(100)] }) });
  assert.strictEqual(r.status, 201);
  const piezaBodega = await r.json();
  assert.strictEqual(piezaBodega.fotos.length, 3);

  r = await fetch(`${BASE}/api/bodega/inventario`, { method: 'POST', headers, body: JSON.stringify({ nombre: 'Neumático', precio_venta: 28000, fotos: [FOTO_OK(10), FOTO_OK(10), FOTO_OK(10), FOTO_OK(10)] }) });
  assert.strictEqual(r.status, 400);

  r = await fetch(`${BASE}/api/bodega/inventario/${piezaBodega.id}`, { method: 'PATCH', headers, body: JSON.stringify({ fotos: [] }) });
  assert.strictEqual(r.status, 200);
  r = await fetch(`${BASE}/api/bodega/inventario/${piezaBodega.id}`, { headers: { Cookie: cookie } });
  const piezaBodegaActualizada = await r.json();
  assert.deepStrictEqual(piezaBodegaActualizada.fotos, []);

  // ---- La tienda pública expone las fotos ----
  r = await fetch(`${BASE}/api/inventario/${item1.id}`, { method: 'PATCH', headers, body: JSON.stringify({ cantidad_disponible: 2 }) });
  assert.strictEqual(r.status, 200);
  r = await fetch(`${BASE}/api/tienda/repuestos`);
  const catalogoPublico = await r.json();
  const vistaItem1 = catalogoPublico.find((x) => x.nombre === 'Alternador');
  assert.ok(vistaItem1, 'el repuesto con fotos debe aparecer en el catálogo público');
  assert.strictEqual(vistaItem1.fotos.length, 2);

  r = await fetch(`${BASE}/api/tienda/repuestos/${encodeURIComponent(vistaItem1.id)}`);
  const detallePublico = await r.json();
  assert.strictEqual(detallePublico.fotos.length, 2);
  assert.ok(detallePublico.fotos[0].startsWith('data:image/'));

  console.log('OK — prueba-fotos-producto.js: todo pasó.');
  process.exit(0);
})().catch((e) => {
  console.error('FALLÓ prueba-fotos-producto.js:', e);
  process.exit(1);
});
