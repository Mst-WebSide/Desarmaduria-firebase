// Prueba de extremo a extremo de cuentas de cliente, carro de compra y
// pedidos de la tienda pública — completamente separado de las cuentas de
// personal (/usuarios). Sin sesión de cliente, el carro y el pedido deben
// rechazarse; con sesión, el carro debe reflejar siempre precio/stock
// actuales y nunca prometer más de lo que hay.
const assert = require('assert');
const { FirestoreFalso, FieldValue } = require('./fake-firestore');

const PUERTO = 3471;
process.env.PORT = String(PUERTO);
const BASE = `http://localhost:${PUERTO}`;

function cookieDe(res) {
  const set = res.headers.get('set-cookie');
  return set ? set.split(';')[0] : null;
}

(async () => {
  const db = new FirestoreFalso();
  await db.collection('negocios').doc('1').set({ nombre: 'Desarmaduría Quillota', telefono_dueno: '+56 9 1234 5678', activo: 1 });
  await db.collection('negocios').doc('1').collection('inventario').doc('inv1').set({
    codigo: '2205-PF', nombre: 'Pastillas de freno delanteras', categoria: 'Frenos',
    cantidad_disponible: 2, cantidad_minima: 1, precio_venta: 19500, costo_unitario: 8000, activo: 1, fecha_ingreso: new Date().toISOString(),
  });
  await db.collection('negocios').doc('1').collection('inventario_bodega').doc('bod1').set({
    codigo: 'B-001', nombre: 'Batería 12V 60Ah', categoria: 'Eléctrico', cantidad_disponible: 1, cantidad_minima: 1,
    precio_venta: 45000, costo_unitario: 30000, activo: 1, fecha_ingreso: new Date().toISOString(),
  });

  const server = require('../server');
  await server.iniciar(db, FieldValue);

  // ---- Sin sesión de cliente: todo lo que requiere cuenta debe rechazarse ----
  let r = await fetch(`${BASE}/api/tienda/carrito`);
  assert.strictEqual(r.status, 401);
  r = await fetch(`${BASE}/api/tienda/carrito`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: 'd_inv1' }) });
  assert.strictEqual(r.status, 401);
  r = await fetch(`${BASE}/api/tienda/auth/me`);
  assert.strictEqual(await r.json(), null, 'sin cookie, /auth/me debe devolver null (no error)');

  // ---- Registro ----
  r = await fetch(`${BASE}/api/tienda/auth/registro`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nombre: 'Juan Pérez', email: 'Juan@Correo.cl', password: '123456', telefono: '+56911112222' }),
  });
  assert.strictEqual(r.status, 201);
  const cookieCliente = cookieDe(r);
  assert.ok(cookieCliente, 'debe fijar la cookie sesion_cliente');
  assert.ok(cookieCliente.startsWith('sesion_cliente='), 'la cookie debe llamarse sesion_cliente, no sesion (para no pisar la del personal)');
  let registro = await r.json();
  assert.strictEqual(registro.email, 'juan@correo.cl', 'el email debe normalizarse a minúsculas');
  assert.ok(!('password_hash' in registro), 'nunca debe exponer el hash de la contraseña');
  assert.ok(!('salt' in registro), 'nunca debe exponer el salt');

  // Email repetido -> 409
  r = await fetch(`${BASE}/api/tienda/auth/registro`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nombre: 'Otro', email: 'juan@correo.cl', password: 'otraclave' }),
  });
  assert.strictEqual(r.status, 409);

  // Contraseña muy corta -> 400
  r = await fetch(`${BASE}/api/tienda/auth/registro`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nombre: 'X', email: 'x@correo.cl', password: '123' }),
  });
  assert.strictEqual(r.status, 400);

  // ---- /auth/me con sesión ----
  r = await fetch(`${BASE}/api/tienda/auth/me`, { headers: { Cookie: cookieCliente } });
  assert.strictEqual((await r.json()).nombre, 'Juan Pérez');

  // ---- Login con contraseña incorrecta ----
  r = await fetch(`${BASE}/api/tienda/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'juan@correo.cl', password: 'mala' }) });
  assert.strictEqual(r.status, 401);

  // ---- Login correcto ----
  r = await fetch(`${BASE}/api/tienda/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'juan@correo.cl', password: '123456' }) });
  assert.strictEqual(r.status, 200);
  const cookieLogin = cookieDe(r);

  // ---- Carro: agregar, respeta el stock máximo ----
  r = await fetch(`${BASE}/api/tienda/carrito`, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookieLogin }, body: JSON.stringify({ id: 'd_inv1', cantidad: 1 }) });
  assert.strictEqual(r.status, 200);
  let carrito = await r.json();
  assert.strictEqual(carrito.items.length, 1);
  assert.strictEqual(carrito.items[0].cantidad, 1);
  assert.strictEqual(carrito.total, 19500);

  // Pedir 5 más de un repuesto con solo 2 de stock -> se recorta a 2, no a 6
  r = await fetch(`${BASE}/api/tienda/carrito`, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookieLogin }, body: JSON.stringify({ id: 'd_inv1', cantidad: 5 }) });
  carrito = await r.json();
  assert.strictEqual(carrito.items[0].cantidad, 2, 'nunca debe superar el stock real disponible (2)');

  // Agregar la batería (bodega, stock 1)
  r = await fetch(`${BASE}/api/tienda/carrito`, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookieLogin }, body: JSON.stringify({ id: 'b_bod1', cantidad: 1 }) });
  carrito = await r.json();
  assert.strictEqual(carrito.items.length, 2);
  assert.strictEqual(carrito.total, 19500 * 2 + 45000);

  // Bajar la cantidad de las pastillas a 1
  r = await fetch(`${BASE}/api/tienda/carrito/d_inv1`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', Cookie: cookieLogin }, body: JSON.stringify({ cantidad: 1 }) });
  carrito = await r.json();
  assert.strictEqual(carrito.items.find((i) => i.id === 'd_inv1').cantidad, 1);

  // Quitar la batería
  r = await fetch(`${BASE}/api/tienda/carrito/b_bod1`, { method: 'DELETE', headers: { Cookie: cookieLogin } });
  carrito = await r.json();
  assert.strictEqual(carrito.items.length, 1);

  // ---- Pedido sin dirección -> 400 ----
  r = await fetch(`${BASE}/api/tienda/pedido`, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookieLogin }, body: JSON.stringify({}) });
  assert.strictEqual(r.status, 400);

  // ---- Pedido con dirección -> crea el pedido y vacía el carro ----
  r = await fetch(`${BASE}/api/tienda/pedido`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookieLogin },
    body: JSON.stringify({ direccion_envio: { direccion: 'Calle Falsa 123', comuna: 'Quillota', telefono_contacto: '+56911112222' } }),
  });
  assert.strictEqual(r.status, 201);
  const pedido = await r.json();
  assert.strictEqual(pedido.numero, 1);
  assert.strictEqual(pedido.total, 19500);
  assert.strictEqual(pedido.items.length, 1);
  assert.ok(!('password_hash' in pedido), 'el pedido jamás debe incluir datos sensibles del cliente');

  r = await fetch(`${BASE}/api/tienda/carrito`, { headers: { Cookie: cookieLogin } });
  carrito = await r.json();
  assert.strictEqual(carrito.items.length, 0, 'el carro debe quedar vacío después de confirmar el pedido');

  // ---- Historial de pedidos del cliente ----
  r = await fetch(`${BASE}/api/tienda/pedidos`, { headers: { Cookie: cookieLogin } });
  const pedidos = await r.json();
  assert.strictEqual(pedidos.length, 1);
  assert.strictEqual(pedidos[0].cliente_email, 'juan@correo.cl');

  // ---- Logout invalida la sesión ----
  r = await fetch(`${BASE}/api/tienda/auth/logout`, { method: 'POST', headers: { Cookie: cookieLogin } });
  assert.strictEqual(r.status, 200);
  r = await fetch(`${BASE}/api/tienda/carrito`, { headers: { Cookie: cookieLogin } });
  assert.strictEqual(r.status, 401, 'la sesión debe quedar invalidada después de cerrar sesión');

  console.log('OK — prueba-tienda-cuentas.js: todo pasó.');
  process.exit(0);
})().catch((e) => {
  console.error('FALLÓ prueba-tienda-cuentas.js:', e);
  process.exit(1);
});
