// Clientes: búsqueda, datos que faltan, importación y mensaje para confirmar. Usa pedido.js.
if (typeof module !== 'undefined') Object.assign(globalThis, require('./pedido.js'));

const CAMPOS_CLIENTE = {
  nombre: 'Nombre', apellidos: 'Apellidos', email: 'Correo', telefono: 'Teléfono', direccion: 'Dirección',
  ciudad: 'Ciudad', codigo_postal: 'Código postal', pais: 'País', fecha_nacimiento: 'Fecha de nacimiento',
};
// Datos que pueden quedar por confirmar con el cliente
const CONFIRMABLES = ['telefono', 'ciudad', 'codigo_postal', 'fecha_nacimiento'];
const dudosos = (c) => CONFIRMABLES.filter(k => c[k] && (c.por_confirmar || []).includes(k));
const direccionDudosa = (c) => ['sugerida', 'cp', 'no_encontrada'].includes(c.direccion_revision);
const faltanCliente = (c) => Object.keys(CAMPOS_CLIENTE).filter(k => !c[k]);

// Cada palabra debe salir en el nombre, los apellidos o el correo; si escribes números, busca en el teléfono
function buscarClientes(lista, texto) {
  const q = llano(texto);
  if (!q) return lista;
  if (/^\+?[\d\s().-]+$/.test(q) && digitos(q)) return lista.filter(c => digitos(c.telefono).includes(digitos(q)));
  const palabras = q.split(/\s+/);
  return lista.filter(c => { const t = llano(`${c.nombre} ${c.apellidos} ${c.email}`); return palabras.every(p => t.includes(p)); });
}

// Deja los datos como los pide el cobro; lo que no se entiende queda vacío
function limpiarCliente(c) {
  const d = Object.fromEntries(Object.keys(CAMPOS_CLIENTE).map(k => [k, String(c[k] ?? '').trim()]));
  d.email = d.email.toLowerCase();
  d.pais = PAISES[d.pais.toUpperCase()] ? d.pais.toUpperCase() : pais(d.pais);
  d.telefono = d.telefono ? telefonoLimpio(d.telefono, d.pais || 'US') : '';
  d.fecha_nacimiento = leerFecha(d.fecha_nacimiento);
  d.nota = String(c.nota ?? '').trim();
  const marcas = Array.isArray(c.por_confirmar) ? c.por_confirmar : String(c.por_confirmar ?? '').replace(/^true$/, 'ciudad codigo_postal').split(/\s+/);
  d.por_confirmar = dudosos({ ...d, por_confirmar: marcas });
  return d;
}

// Lo que ya está guardado manda: lo nuevo solo rellena huecos
function fusionarCliente(guardado, nuevo) {
  if (!guardado) return nuevo;
  const d = Object.fromEntries(Object.keys(CAMPOS_CLIENTE).map(k => [k, guardado[k] || nuevo[k]]));
  return { ...d, nota: guardado.nota || nuevo.nota, por_confirmar: [...dudosos(guardado), ...dudosos(nuevo).filter(k => !guardado[k])] };
}

function leerCSV(texto) {
  const filas = [[]];
  let v = '', dentro = false;
  const t = texto.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (dentro) { if (c !== '"') v += c; else if (t[i + 1] === '"') { v += '"'; i++; } else dentro = false; }
    else if (c === '"') dentro = true;
    else if (c === ',' || c === '\n') { filas.at(-1).push(v); v = ''; if (c === '\n') filas.push([]); }
    else v += c;
  }
  filas.at(-1).push(v);
  const [cabecera, ...resto] = filas.filter(f => f.some(x => x.trim()));
  return (resto || []).map(f => Object.fromEntries(cabecera.map((k, i) => [k.trim(), f[i] ?? ''])));
}

// El mismo formato del cuestionario, para rellenar el pedido
function textoPedido(c, p) {
  return [
    ['Nombre', c.nombre], ['Apellidos', c.apellidos], ['Correo', c.email], ['Teléfono', c.telefono], ['Dirección', c.direccion],
    ['Ciudad', c.ciudad], ['Código postal', c.codigo_postal], ['País', PAISES[c.pais]?.[0]], ['Fecha de nacimiento', c.fecha_nacimiento],
  ].filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`)
    .concat('Recibe', [p?.beneficiario_nombre, p?.beneficiario_telefono, p?.beneficiario_direccion].filter(Boolean)).join('\n');
}

// Pregunta solo lo que falta o está por confirmar. Si el teléfono es dudoso, primero comprueba quién es, sin mandar sus datos
function mensajeConfirmar(c) {
  if (dudosos(c).includes('telefono')) {
    return `Hola, te escribimos de La Familiar 🧡\n¿Hablamos con ${c.nombre} ${c.apellidos}`.trim() + '? Queremos dejar listos tus datos de facturación para tu próxima compra.';
  }
  const faltan = faltanCliente(c).map(k => CAMPOS_CLIENTE[k]);
  const estimados = dudosos(c).map(k => [CAMPOS_CLIENTE[k], k === 'fecha_nacimiento' ? c[k].split('-').reverse().join('/') : c[k]]);
  const calle = c.direccion_revision === 'sugerida' ? c.direccion_sugerida : c.direccion;
  const revisar = [...(calle && (estimados.length || direccionDudosa(c)) ? [['Dirección', calle]] : []), ...estimados];
  return [
    `Hola${c.nombre ? ' ' + c.nombre : ''}, te escribimos de La Familiar 🧡`,
    'Queremos dejar listos tus datos de facturación para que en tu próxima compra solo pongas la tarjeta.',
    ...(revisar.length ? ['', '¿Esto es correcto?', ...revisar.map(([k, v]) => `${k}: ${v}`)] : []),
    ...(faltan.length ? ['', revisar.length ? 'Y nos falta:' : 'Nos falta:', ...faltan.map(f => `• ${f}`)] : []),
    '', 'No mandes datos de tu tarjeta. Gracias.',
  ].join('\n');
}

if (typeof module !== 'undefined') module.exports = { direccionDudosa, dudosos, faltanCliente, buscarClientes, limpiarCliente, fusionarCliente, leerCSV, textoPedido, mensajeConfirmar };
