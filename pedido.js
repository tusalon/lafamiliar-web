// Cuestionario de WhatsApp y su lectura. El cuestionario y las etiquetas van juntos.
const CAMPOS = [
  // [clave, etiqueta en el cuestionario]
  ['combo', 'Combo'],
  ['name', 'Nombre'],
  ['lastName', 'Apellidos'],
  ['email', 'Correo'],
  ['phone', 'Teléfono'],
  ['address', 'Dirección'],
  ['city', 'Ciudad'],
  ['postCode', 'Código postal'],
  ['countryIso', 'País'],
  ['dateOfBirth', 'Fecha de nacimiento (día/mes/año)'],
  ['beneficiario_nombre', 'Recibe en Cuba'],
  ['beneficiario_telefono', 'Teléfono en Cuba'],
  ['beneficiario_direccion', 'Dirección en Cuba'],
  ['acepta', 'Acepto (SI/NO)'],
];

const PAISES = {
  US: ['estados unidos', 'usa', 'us', 'eeuu', 'ee uu', 'united states'], ES: ['espana', 'es'], CA: ['canada', 'ca'],
  MX: ['mexico', 'mx'], IT: ['italia', 'it'], DE: ['alemania', 'de'], FR: ['francia', 'fr'],
  GB: ['reino unido', 'inglaterra', 'uk', 'gb'], UY: ['uruguay', 'uy'], CL: ['chile', 'cl'], BR: ['brasil', 'br'],
};

const llano = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const clave = (etiqueta) => llano(etiqueta.replace(/\(.*?\)/g, '').replace(/[*_]/g, ''));

function cuestionario(combos, valores = {}) {
  const lineas = CAMPOS.map(([k, e]) => `${e}: ${valores[k] ?? ''}`);
  const opciones = combos.map(c => `${c.nombre} $${Number(c.precio) + Number(c.envio)}`).join(' / ');
  return [
    '🧡 La Familiar — tu pedido',
    'Copia este mensaje, escribe después de los dos puntos y envíalo.',
    '⚠️ No mandes datos de tu tarjeta por aquí.',
    `Combos: ${opciones}`,
    '',
    lineas[0],
    '',
    '— Quien paga (como aparece en su tarjeta) —',
    ...lineas.slice(1, 10),
    '',
    '— Quien recibe en Cuba —',
    ...lineas.slice(10, 13),
    '',
    'Acepto los términos de TropiPay (https://www.tropipay.com/terms) y que le envíen mis datos para el pago.',
    lineas[13],
  ].join('\n');
}

function leerFecha(texto) {
  const m = String(texto).trim().match(/^(\d{1,4})[\/\-. ](\d{1,2})[\/\-. ](\d{2,4})$/);
  if (!m) return '';
  let [, a, b, c] = m;
  let dia, mes, anio;
  if (a.length === 4) [anio, mes, dia] = [a, b, c];
  else [dia, mes, anio] = [a, b, c];
  // En EE. UU. suelen escribir mes/día
  if (Number(mes) > 12) [dia, mes] = [mes, dia];
  if (String(anio).length !== 4 || mes < 1 || mes > 12 || dia < 1 || dia > 31) return '';
  return `${anio}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

function leerRespuesta(texto, combos) {
  const porClave = new Map(CAMPOS.map(([k, e]) => [clave(e), k]));
  const d = {};
  for (let linea of String(texto).split('\n')) {
    linea = linea.replace(/^\[[^\]]*\][^:]*:\s*/, ''); // "[10:32, 8/12] Ana: " al copiar varios mensajes
    const i = linea.indexOf(':');
    if (i < 0) continue;
    const k = porClave.get(clave(linea.slice(0, i)));
    const v = linea.slice(i + 1).trim();
    if (k && v) d[k] = v;
  }
  const pedido = llano(d.combo);
  const combo = pedido && combos.find(c =>
    pedido.includes(llano(c.nombre).split(' ').pop()) ||
    (pedido.match(/\d+/g) || []).includes(String(Number(c.precio) + Number(c.envio))));
  d.countryIso = Object.keys(PAISES).find(iso => PAISES[iso].includes(llano(d.countryIso).replace(/\./g, ''))) || '';
  d.dateOfBirth = leerFecha(d.dateOfBirth ?? '');
  d.acepta = /^si\b/.test(llano(d.acepta));
  if (!/^\S+@\S+\.\S+$/.test(d.email ?? '')) d.email = '';

  const faltan = CAMPOS
    .filter(([k]) => k === 'combo' ? !combo : k !== 'beneficiario_telefono' && !d[k])
    .map(([, e]) => e);
  return { datos: d, combo: combo || null, faltan };
}

if (typeof module !== 'undefined') module.exports = { cuestionario, leerRespuesta };
