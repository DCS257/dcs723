// Informe de presupuesto de gobernanza — informa, no bloquea.
//
// Uso: pnpm gobernanza:informe
//
// El orchestrator lo ejecuta al abrir cada puerta y pega el resultado en la
// evidencia. El script nunca falla: si el número se sale del objetivo, decide el
// humano en esa puerta (borrar reglas, subir el objetivo o aceptar la deriva con
// motivo escrito).
import { readFileSync } from 'node:fs';

const RUTA = 'docs/gobernanza.md';
const OBJETIVO_REGLAS = 13;
const REFERENCIA_LINEAS = 200;

const texto = readFileSync(RUTA, 'utf8');
const lineas = texto.split('\n').length;

// Cada regla empieza por «**R-n —»
const bloques = texto.split(/(?=^\*\*R-\d+ —)/m).slice(1);

const sinIncidente = bloques
  .filter((b) => !/\*Incidente:\*/.test(b))
  .map((b) => b.slice(0, 40).replace(/\n/g, ' '));
const sinDueno = bloques
  .filter((b) => !/\*Dueño:\*/.test(b))
  .map((b) => b.slice(0, 40).replace(/\n/g, ' '));

console.log(
  `gobernanza: ${bloques.length} reglas (objetivo ${OBJETIVO_REGLAS}), ` +
    `${lineas} líneas (referencia ${REFERENCIA_LINEAS})`,
);

if (sinIncidente.length) {
  console.log(`  aviso: ${sinIncidente.length} regla(s) sin incidente citado`);
  for (const r of sinIncidente) console.log(`    - ${r}`);
}
if (sinDueno.length) {
  console.log(`  aviso: ${sinDueno.length} regla(s) sin dueño`);
  for (const r of sinDueno) console.log(`    - ${r}`);
}
if (bloques.length > OBJETIVO_REGLAS) {
  console.log('  aviso: por encima del objetivo; decidir en la puerta');
}
if (lineas > REFERENCIA_LINEAS) {
  console.log('  aviso: el documento creció por encima de la referencia');
}
