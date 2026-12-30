// Prueba del formulario público de "Cotiza o agenda tu hora"
// (public/tienda-servicios.html -> POST /api/tienda/solicitud-servicio).
// No requiere cuenta de cliente (es solo un formulario de contacto), pero
// cada envío válido debe quedar guardado en el negocio para que el equipo
// pueda revisar y contactar aunque el cliente no llegue a enviar el WhatsApp.
const assert = require('assert');
const { FirestoreFalso, FieldValue } = require('./fake-firestore');

const PUERTO = 3472;
process.env.PORT = String(PUERTO);
const BASE = `http://localhost:${PUERTO}`;

(async () => {
  const db = new FirestoreFalso();
  await db.collection('negocios').doc('1').set({ nombre: 'Desarmaduría Quillota', telefono_dueno: '+56 9 1234 5678', activo: 1 });

  const server = require('../server');
  await server.iniciar(db, FieldValue);

  const datosValidos = {
    nombre: 'Marta Soto',
    telefono: '+56 9 8765 4321',
    correo: 'Marta@Correo.cl',
    vehiculo: 'Toyota Yaris 2016',
    servicios: ['Cambio de neumáticos', 'Alineación y balanceo'],
    notas: 'Necesito que sea antes del viernes si se puede.',
  };

  // ---- Validaciones: faltan campos ----
  let r = await fetch(`${BASE}/api/tienda/solicitud-servicio`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...datosValidos, nombre: '' }),
  });
  assert.strictEqual(r.status, 400, 'sin nombre debe rechazarse');

  r = await fetch(`${BASE}/api/tienda/solicitud-servicio`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...datosValidos, correo: 'no-es-un-correo' }),
  });
  assert.strictEqual(r.status, 400, 'correo inválido debe rechazarse');

  r = await fetch(`${BASE}/api/tienda/solicitud-servicio`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...datosValidos, servicios: [] }),
  });
  assert.strictEqual(r.status, 400, 'sin ningún servicio marcado debe rechazarse');

  r = await fetch(`${BASE}/api/tienda/solicitud-servicio`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...datosValidos, telefono: '' }),
  });
  assert.strictEqual(r.status, 400, 'sin teléfono debe rechazarse');

  // ---- Envío válido ----
  r = await fetch(`${BASE}/api/tienda/solicitud-servicio`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(datosValidos),
  });
  assert.strictEqual(r.status, 201);
  const creada = await r.json();
  assert.strictEqual(creada.numero, 1);
  assert.strictEqual(creada.nombre, 'Marta Soto');
  assert.strictEqual(creada.correo, 'marta@correo.cl', 'el correo debe normalizarse a minúsculas');
  assert.deepStrictEqual(creada.servicios, ['Cambio de neumáticos', 'Alineación y balanceo']);
  assert.strictEqual(creada.estado, 'nueva');

  // ---- Una opción de servicio no reconocida se descarta silenciosamente ----
  r = await fetch(`${BASE}/api/tienda/solicitud-servicio`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...datosValidos, servicios: ['Cambio de neumáticos', 'Servicio inventado'] }),
  });
  assert.strictEqual(r.status, 201);
  const segunda = await r.json();
  assert.strictEqual(segunda.numero, 2, 'la numeración correlativa debe avanzar por negocio');
  assert.deepStrictEqual(segunda.servicios, ['Cambio de neumáticos'], 'una opción no reconocida debe descartarse, no romper la solicitud');

  // ---- Queda realmente guardada en el negocio, lista para que el equipo la revise ----
  const guardadas = await db.collection('negocios').doc('1').collection('solicitudes_taller').get();
  assert.strictEqual(guardadas.docs.length, 2);

  console.log('OK — prueba-tienda-solicitud-taller.js: todo pasó.');
  process.exit(0);
})().catch((err) => {
  console.error('❌', err);
  process.exit(1);
});
