// Script de diagnóstico: solo lee, no cambia nada. Muestra cuántos
// documentos hay en cada colección y si el negocio "1" (Desarmadur\u00eda
// Quillota) existe, para entender por qué no aparecen el inventario ni el
// nombre del negocio.
//
// Uso:
//   $env:GOOGLE_APPLICATION_CREDENTIALS = "C:\Users\lucas\Downloads\desarmaduria-quillota-firebase-adminsdk-fbsvc-e3f627b55c.json"
//   node migracion/diagnostico.js
require('dotenv').config({ quiet: true });
const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');

async function main() {
  initializeApp();
  const db = getFirestore();

  const colecciones = [
    'negocios', 'usuarios', 'vehiculos', 'inventario', 'catalogo_repuestos',
    'repisas', 'compras_bodega', 'inventario_bodega', 'ventas',
    'taller_ordenes', 'auditoria', 'chats', 'config_app',
  ];

  console.log('=== Cantidad de documentos por colección ===');
  for (const c of colecciones) {
    const snap = await db.collection(c).count().get();
    console.log(`  ${c.padEnd(20)} ${snap.data().count}`);
  }

  console.log('\n=== Negocio "1" (Desarmadur\u00eda Quillota) ===');
  const neg = await db.collection('negocios').doc('1').get();
  console.log('  existe:', neg.exists);
  if (neg.exists) console.log('  datos:', JSON.stringify(neg.data()));

  console.log('\n=== Usuario "leandro" ===');
  const u = await db.collection('usuarios').doc('leandro').get();
  console.log('  existe:', u.exists);
  if (u.exists) {
    const d = u.data();
    console.log('  negocio_id:', d.negocio_id, '| rol:', d.rol, '| activo:', d.activo);
  }

  console.log('\nListo.');
  process.exit(0);
}

main().catch((e) => {
  console.error('ERROR:', e.message);
  process.exit(1);
});
