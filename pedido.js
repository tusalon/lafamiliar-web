// Cuestionario de WhatsApp y lectura de la respuesta: un dato por línea, con o sin etiqueta.
const PAISES = {
  US: ['estados unidos', 'usa', 'us', 'eeuu', 'ee uu', 'eu', 'united states'], ES: ['espana'], CA: ['canada'],
  MX: ['mexico'], IT: ['italia'], DE: ['alemania'], FR: ['francia'],
  GB: ['reino unido', 'inglaterra', 'uk'], UY: ['uruguay'], CL: ['chile'], BR: ['brasil'],
  BE: ['belgica'], HU: ['hungria', 'hungary'], IE: ['irlanda', 'ireland'], SE: ['suecia', 'sweden'],
  AR: ['argentina'], AT: ['austria'], BO: ['bolivia'], CH: ['suiza'], CO: ['colombia'], CR: ['costa rica'], CZ: ['chequia'], DK: ['dinamarca'],
  DO: ['republica dominicana'], EC: ['ecuador'], FI: ['finlandia'], GR: ['grecia'], GT: ['guatemala'], GY: ['guyana'], HN: ['honduras'], JM: ['jamaica'],
  NI: ['nicaragua'], NL: ['paises bajos', 'holanda'], NO: ['noruega'], PA: ['panama'], PE: ['peru'], PL: ['polonia'], PR: ['puerto rico'], PT: ['portugal'],
  PY: ['paraguay'], RO: ['rumania'], SR: ['surinam'], SV: ['el salvador'], VE: ['venezuela'],
};
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MESES_EN = { jan: 1, apr: 4, aug: 8, dec: 12 };
const ETIQUETAS = {
  'nombre y apellidos': 'completo', 'nombre': 'completo', 'apellidos': 'lastName', 'correo': 'email', 'email': 'email',
  'telefono': 'phone', 'telefono en cuba': 'phone', 'direccion': 'address', 'direccion en cuba': 'address',
  'ciudad': 'city', 'codigo postal': 'postCode', 'zip': 'postCode', 'pais': 'countryIso', 'fecha de nacimiento': 'dateOfBirth',
};

const llano = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const digitos = (s) => s.replace(/\D/g, '');
const esTelefono = (s) => /^\+?[\d\s().-]+$/.test(s) && digitos(s).length >= 7;
const pais = (s) => Object.keys(PAISES).find(iso => PAISES[iso].includes(llano(s).replace(/\./g, ''))) || '';
function telefonoLimpio(s, iso) {
  const n = digitos(s);
  return ['US', 'CA'].includes(iso) && n.length === 10 ? `+1${n}` : `+${n}`;
}

function cuestionario() {
  return [
    '🧡 La Familiar',
    'Mándame estos datos, uno por línea:',
    '',
    'Nombre y apellidos',
    'Correo',
    'Teléfono',
    'Dirección',
    'Ciudad',
    'Código postal',
    'País',
    'Fecha de nacimiento',
    'Recibe',
    'Nombre de quien recibe',
    'Teléfono en Cuba',
    'Dirección en Cuba',
    'Municipio',
    '',
    'No mandes datos de tu tarjeta. Al enviarme esto aceptas que lo usemos para tu pago con TropiPay y sus términos.',
  ].join('\n');
}

function leerFecha(texto) {
  const t = llano(texto).replace(/\b(de|del)\b/g, ' ').replace(/[,]/g, ' ').replace(/\s+/g, ' ').trim();
  const mesDe = (palabra) => MESES_EN[palabra.slice(0, 3)] || MESES.indexOf(palabra.slice(0, 3)) + 1;
  let dia, mes, anio, m;
  if ((m = t.match(/^(\d{1,2}) ([a-z]{3,}) (\d{4})$/))) [dia, mes, anio] = [m[1], mesDe(m[2]), m[3]];
  else if ((m = t.match(/^([a-z]{3,}) (\d{1,2}) (\d{4})$/))) [dia, mes, anio] = [m[2], mesDe(m[1]), m[3]];
  else if ((m = t.match(/^(\d{4})[\/\-. ](\d{1,2})[\/\-. ](\d{1,2})$/))) [anio, mes, dia] = [m[1], m[2], m[3]];
  else if ((m = t.match(/^(\d{1,2})[\/\-. ](\d{1,2})[\/\-. ](\d{4})$/))) {
    [dia, mes, anio] = [m[1], m[2], m[3]];
    if (Number(mes) > 12) [dia, mes] = [mes, dia]; // en EE. UU. suelen escribir mes/día
  }
  if (!anio || mes < 1 || mes > 12 || dia < 1 || dia > 31) return '';
  return `${anio}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

// Separa "Etiqueta: valor"; si la etiqueta no se conoce, la línea entera es el valor
function partir(linea) {
  const i = linea.indexOf(':');
  const k = i > 0 && ETIQUETAS[llano(linea.slice(0, i).replace(/\(.*?\)|[*_]/g, ''))];
  return k ? [k, linea.slice(i + 1).trim()] : [null, linea];
}

function leerPagador(lineas) {
  const d = {};
  const sueltas = [];
  for (const linea of lineas) {
    const [k, v] = partir(linea);
    if (!v) continue;
    if (k) d[k] = v;
    else if (/\S+@\S+\.\S+/.test(v)) d.email = v.match(/\S+@\S+\.[a-z]+/i)[0];
    else if (leerFecha(v)) d.dateOfBirth = v;
    else if (pais(v)) d.countryIso = v;
    else if (esTelefono(v) && digitos(v).length >= 10) d.phone = v;
    else if (/^(\d{4,6}(-\d{4})?|[a-z]\d[a-z] ?\d[a-z]\d)$/i.test(v)) d.postCode = v;
    else if (/\d/.test(v) && !d.address) d.address = v;
    else sueltas.push(v);
  }
  // Lo que queda es texto: nombre, (dirección sin número) y ciudad, en ese orden
  if (!d.completo) d.completo = sueltas.shift();
  if (!d.address && sueltas.length > 1) d.address = sueltas.shift();
  if (!d.city) d.city = sueltas.shift();

  const nombre = (d.completo ?? '').split(/\s+/).filter(Boolean);
  const corte = d.lastName ? nombre.length : nombre.length >= 4 ? 2 : 1;
  d.name = nombre.slice(0, corte).join(' ');
  d.lastName = d.lastName || nombre.slice(corte).join(' ');
  delete d.completo;

  d.countryIso = d.countryIso ? pais(d.countryIso) : 'US';
  d.dateOfBirth = leerFecha(d.dateOfBirth ?? '');
  if (d.phone) d.phone = telefonoLimpio(d.phone, d.countryIso);
  return d;
}

function leerBeneficiario(lineas) {
  const d = {};
  const sueltas = [];
  for (const linea of lineas) {
    const [k, v] = partir(linea);
    if (!v) continue;
    if (k === 'completo') d.nombre = v;
    else if (k === 'phone' || (!k && esTelefono(v))) d.telefono = v;
    else if (k === 'address') d.direccion = v;
    else sueltas.push(v);
  }
  if (!d.nombre) d.nombre = sueltas.shift();
  if (!d.direccion) d.direccion = sueltas.join(', ');
  return { beneficiario_nombre: d.nombre ?? '', beneficiario_telefono: d.telefono ?? '', beneficiario_direccion: d.direccion };
}

// Municipio nombrado en la dirección; gana el nombre más largo ("La Habana del Este" antes que "Habana")
function municipioEn(texto, lista) {
  const t = ' ' + llano(texto).replace(/[^a-z0-9]+/g, ' ') + ' ';
  const corto = (n) => llano(n).replace(/^la /, '').replace(/ de la revolucion$/, '').replace(/[^a-z0-9]+/g, ' ');
  return lista
    .filter(m => t.includes(' ' + llano(m.nombre).replace(/[^a-z0-9]+/g, ' ') + ' ') || t.includes(' ' + corto(m.nombre) + ' '))
    .sort((a, b) => b.nombre.length - a.nombre.length)[0] || null;
}

function leerRespuesta(texto) {
  const lineas = String(texto).split('\n')
    .map(l => l.replace(/^\[[^\]]*\][^:]*:\s*/, '').trim()) // "[10:32, 8/12] Ana: " al copiar varios mensajes
    .filter(Boolean);
  const i = lineas.findIndex(l => /^[*_\s]*recibe\b/i.test(l));
  const resto = i < 0 ? [] : [lineas[i].replace(/^[*_\s]*recibe( en cuba)?[*_\s:]*/i, ''), ...lineas.slice(i + 1)].filter(Boolean);
  const datos = { ...leerPagador(i < 0 ? lineas : lineas.slice(0, i)), ...leerBeneficiario(resto) };

  const obligatorios = {
    name: 'Nombre', lastName: 'Apellidos', email: 'Correo', phone: 'Teléfono', address: 'Dirección', city: 'Ciudad',
    postCode: 'Código postal', countryIso: 'País', dateOfBirth: 'Fecha de nacimiento',
    beneficiario_nombre: 'Quién recibe (después de la palabra «Recibe»)', beneficiario_direccion: 'Dirección en Cuba',
  };
  const faltan = Object.keys(obligatorios).filter(k => !datos[k]).map(k => obligatorios[k]);
  return { datos, faltan };
}

if (typeof module !== 'undefined') module.exports = { cuestionario, leerRespuesta, municipioEn, PAISES, llano, digitos, pais, leerFecha, telefonoLimpio };
