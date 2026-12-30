// Script de un solo uso: borra TODOS los usuarios migrados (los 5 del
// negocio real "Desarmadur\u00eda Quillota") y deja una única cuenta admin, que
// después puede crear más usuarios desde Administración.
//
// No toca nada más: inventario, vehículos, ventas, catálogo, etc. quedan
// exactamente igual.
//
// Uso (desde la carpeta del proyecto, con la variable de entorno de
// credenciales ya puesta, igual que para correr-migracion.js):
//
//   $env:GOOGLE_APPLICATION_CREDENTIALS = "C:\Users\lucas\Downloads\desarmaduria-quillota-firebase-adminsdk-fbsvc-e3f627b55c.json"
//   node migracion/dejar-un-admin.js
require('dotenv').config({ quiet: true });
const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const auth = require('../auth');
const { crearUsuariosDb } = require('../db/usuarios');

const NEGOCIO_ID = '1'; // Desarmadur\u00eda Quillota
const NUEVO_USUARIO = 'leandro';
const NUEVO_NOMBRE = 'Leandro';
const NUEVA_PASSWORD = 'Desarme2026';

async function main() {
  initializeApp();
  const db = getFirestore();
  const usuariosDb = crearUsuariosDb(db);

  // 1. Borrar todos los usuarios existentes.
  const snapUsuarios = await db.collection('usuarios').get();
  console.log(`Borrando ${snapUsuarios.size} usuario(s) existente(s)...`);
  for (const doc of snapUsuarios.docs) {
    console.log(`  - ${doc.id}`);
    await doc.ref.delete();
  }

  // 2. Borrar todas las sesiones activas (quedarían huérfanas de todas formas).
  const snapSesiones = await db.collection('sesiones').get();
  if (snapSesiones.size) {
    console.log(`Borrando ${snapSesiones.size} sesión(es) activa(s)...`);
    for (const doc of snapSesiones.docs) await doc.ref.delete();
  }

  // 3. Crear el único admin nuevo.
  const { hash, salt } = auth.hashPassword(NUEVA_PASSWORD);
  const claveCifrado = await usuariosDb.obtenerClaveCifrado();
  const passwordPlana = auth.cifrarTexto(NUEVA_PASSWORD, claveCifrado);

  await usuariosDb.crear(NUEVO_USUARIO, {
    negocio_id: NEGOCIO_ID,
    nombre: NUEVO_NOMBRE,
    password_hash: hash,
    salt,
    rol: 'admin',
    activo: 1,
    debe_cambiar_password: 0,
    password_plana: passwordPlana,
    intentos_ver_password: 0,
    bloqueado_ver_password: 0,
    creado_en: new Date().toISOString(),
  });

  console.log(`\nListo. Admin único creado:`);
  console.log(`  usuario: ${NUEVO_USUARIO}`);
  console.log(`  nombre:  ${NUEVO_NOMBRE}`);
  console.log(`  rol:     admin`);
  console.log(`\nYa puede iniciar sesión en el sitio con ese usuario y la contraseña que definiste, y desde Administración crear al resto de los usuarios.`);
  process.exit(0);
}

main().catch((e) => {
  console.error('Error:', e.message);
  process.exit(1);
});
