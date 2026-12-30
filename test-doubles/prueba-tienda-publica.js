// Prueba de extremo a extremo de la tienda pública (/tienda*.html y
// /api/tienda/*): sin sesión, debe mostrar el inventario real (desarme +
// bodega) de NEGOCIO_PUBLICO_ID, nunca el costo_unitario, y nunca cruzar a
// otro negocio.
const assert = require('assert');
const { FirestoreFalso, FieldValue } = require('./fake-firestore');

const PUERTO = 3459;
process.env.PORT = String(PUERTO);
const BASE = `http://localhost:${PUERTO}`;

(async () => {
  const db = new FirestoreFalso();

  await db.collection('negocios').doc('1').set({
    nombre: 'Desarmaduría Quillota',
    direccion: 'Av. Principal 1234, Quillota',
    telefono_dueno: '+56 9 1234 5678',
    email_contacto: 'contacto@desarmaduriaquillota.cl',
    activo: 1,
  });
  // Negocio "2": NUNCA debe aparecer en la tienda pública (que solo muestra
  // NEGOCIO_PUBLICO_ID = '1') — existe acá solo para probar el aislamiento.
  await db.collection('negocios').doc('2').set({ nombre: 'Otra Desarmaduría', activo: 1 });
  await db.collection('negocios').doc('2').collection('inventario').doc('x1').set({
    nombre: 'Repuesto de otro negocio', categoria: 'Motor', cantidad_disponible: 5, cantidad_minima: 1, precio_venta: 9999, costo_unitario: 1, activo: 1, fecha_ingreso: new Date().toISOString(),
  });

  await db.collection('negocios').doc('1').collection('vehiculos').doc('1').set({
    numero: 1, patente: 'ABCD11', marca: 'Toyota', modelo: 'Yaris', anio: 2016,
  });

  await db.collection('negocios').doc('1').collection('inventario').doc('inv1').set({
    vehiculo_id: '1', codigo: '2205-PF', nombre: 'Pastillas de freno delanteras', categoria: 'Frenos',
    cantidad_disponible: 3, cantidad_minima: 1, precio_venta: 19500, costo_unitario: 8000, ubicacion: 'Repisa B-12',
    fecha_ingreso: '2026-12-20T10:00:00.000Z', activo: 1,
  });
  await db.collection('negocios').doc('1').collection('inventario').doc('inv2').set({
    vehiculo_id: '1', codigo: '2206-PT', nombre: 'Pastillas de freno traseras', categoria: 'Frenos',
    cantidad_disponible: 1, cantidad_minima: 1, precio_venta: 17000, costo_unitario: 7000,
    fecha_ingreso: '2026-12-22T10:00:00.000Z', activo: 1,
  });
  // Inactivo / agotado: NO debe aparecer públicamente.
  await db.collection('negocios').doc('1').collection('inventario').doc('inv3').set({
    nombre: 'Repuesto agotado', categoria: 'Motor', cantidad_disponible: 0, cantidad_minima: 1, precio_venta: 5000, costo_unitario: 1000, activo: 1, fecha_ingreso: '2026-12-01T10:00:00.000Z',
  });
  await db.collection('negocios').doc('1').collection('inventario').doc('inv4').set({
    nombre: 'Repuesto inactivo', categoria: 'Motor', cantidad_disponible: 5, cantidad_minima: 1, precio_venta: 5000, costo_unitario: 1000, activo: 0, fecha_ingreso: '2026-12-01T10:00:00.000Z',
  });

  await db.collection('negocios').doc('1').collection('inventario_bodega').doc('bod1').set({
    codigo: 'B-001', nombre: 'Batería 12V 60Ah', categoria: 'Eléctrico', cantidad_disponible: 4, cantidad_minima: 2,
    precio_venta: 45000, costo_unitario: 30000, fecha_ingreso: '2026-12-26T10:00:00.000Z', activo: 1,
  });

  const server = require('../server');
  await server.iniciar(db, FieldValue);

  // ---- /api/tienda/negocio ----
  let r = await fetch(`${BASE}/api/tienda/negocio`);
  assert.strictEqual(r.status, 200);
  let negocio = await r.json();
  assert.strictEqual(negocio.nombre, 'Desarmaduría Quillota');
  assert.strictEqual(negocio.direccion, 'Av. Principal 1234, Quillota');
  assert.strictEqual(Object.keys(negocio).includes('rut'), false, 'no debe exponer el rut');

  // ---- /api/tienda/repuestos ----
  r = await fetch(`${BASE}/api/tienda/repuestos`);
  assert.strictEqual(r.status, 200);
  let lista = await r.json();
  assert.strictEqual(lista.length, 3, 'solo los 3 activos y con stock (2 desarme + 1 bodega), nunca el agotado/inactivo/de otro negocio');
  assert.ok(!lista.some((p) => p.nombre.includes('otro negocio')), 'jamás debe cruzar al negocio 2');
  assert.ok(!lista.some((p) => 'costo_unitario' in p), 'nunca debe exponer el costo/margen interno');
  assert.ok(!lista.some((p) => 'ubicacion' in p), 'nunca debe exponer la ubicación exacta en bodega');

  const pastillasDelanteras = lista.find((p) => p.codigo === '2205-PF');
  assert.ok(pastillasDelanteras, 'debe incluir el repuesto de desarme');
  assert.strictEqual(pastillasDelanteras.vehiculo_marca, 'Toyota');
  assert.strictEqual(pastillasDelanteras.vehiculo_modelo, 'Yaris');
  assert.strictEqual(pastillasDelanteras.bajo_stock, false);

  const pastillasTraseras = lista.find((p) => p.codigo === '2206-PT');
  assert.strictEqual(pastillasTraseras.cantidad_disponible, 1);
  assert.strictEqual(pastillasTraseras.bajo_stock, true, '1 unidad con mínimo 1 debe marcar bajo_stock');

  const bateria = lista.find((p) => p.codigo === 'B-001');
  assert.ok(bateria, 'debe incluir también el repuesto de bodega (compra directa)');
  assert.strictEqual(bateria.origen, 'bodega');

  // ---- Filtros de búsqueda y categoría ----
  r = await fetch(`${BASE}/api/tienda/repuestos?q=freno`);
  assert.strictEqual((await r.json()).length, 2);
  r = await fetch(`${BASE}/api/tienda/repuestos?categoria=Eléctrico`);
  assert.strictEqual((await r.json()).length, 1);
  r = await fetch(`${BASE}/api/tienda/repuestos?marca=Toyota`);
  assert.strictEqual((await r.json()).length, 2);

  // ---- Detalle por id compuesto ----
  r = await fetch(`${BASE}/api/tienda/repuestos/${pastillasDelanteras.id}`);
  assert.strictEqual(r.status, 200);
  let detalle = await r.json();
  assert.strictEqual(detalle.nombre, 'Pastillas de freno delanteras');
  assert.ok(Array.isArray(detalle.relacionados));
  assert.ok(detalle.relacionados.some((rel) => rel.codigo === '2206-PT'), 'debe sugerir el otro repuesto de Frenos como relacionado');

  r = await fetch(`${BASE}/api/tienda/repuestos/${bateria.id}`);
  assert.strictEqual((await r.json()).nombre, 'Batería 12V 60Ah');

  // Id inexistente o de un repuesto agotado/inactivo -> 404 (no se filtra por id)
  r = await fetch(`${BASE}/api/tienda/repuestos/d_noexiste`);
  assert.strictEqual(r.status, 404);
  r = await fetch(`${BASE}/api/tienda/repuestos/d_inv4`);
  assert.strictEqual(r.status, 404, 'un repuesto inactivo no debe poder verse ni por id directo');

  // ---- Las páginas HTML de la tienda son públicas (sin redirigir a login) ----
  for (const pagina of ['/tienda.html', '/tienda-catalogo.html', '/tienda-repuesto.html', '/tienda-servicios.html']) {
    r = await fetch(`${BASE}${pagina}`, { redirect: 'manual' });
    assert.strictEqual(r.status, 200, `${pagina} debe cargar sin sesión (status ${r.status})`);
  }
  // Una página interna del ERP sigue protegida (no se tocó nada ahí).
  r = await fetch(`${BASE}/inventario.html`, { redirect: 'manual' });
  assert.strictEqual(r.status, 302, '/inventario.html debe seguir redirigiendo a /login.html sin sesión');

  console.log('OK — prueba-tienda-publica.js: todo pasó.');
  process.exit(0);
})().catch((e) => {
  console.error('FALLÓ prueba-tienda-publica.js:', e);
  process.exit(1);
});
