const sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const $ = (id) => document.getElementById(id);
let modoRegistro = false;
let comboSel = null;
let combos = [];
const FACTURACION = ['name', 'lastName', 'phone', 'countryIso', 'address', 'city', 'postCode', 'dateOfBirth'];
let municipios = [];
const dinero = (n) => '$' + Number(n).toFixed(2).replace(/\.00$/, '').replace('.', ',');
const precioCombo = (c) => Number(c.precio) + Number(c.envio);
// Total del botón: combo + domicilio del municipio elegido
function actualizarTotal() {
  if (!comboSel) return;
  const m = municipios.find(x => x.id == $('ben-municipio').value);
  $('btn-pagar').textContent = m
    ? `Pagar ${dinero(precioCombo(comboSel) + Number(m.precio))} con tarjeta`
    : `${dinero(precioCombo(comboSel))} + domicilio: elige el municipio`;
}
$('ben-municipio').onchange = () => { localStorage.setItem('lf_municipio', $('ben-municipio').value); actualizarTotal(); };

// ---------- Auth ----------
$('btn-cambiar').onclick = () => {
  modoRegistro = !modoRegistro;
  $('auth-titulo').textContent = modoRegistro ? 'Crear cuenta' : 'Entrar';
  $('btn-auth').textContent = modoRegistro ? 'Registrarme' : 'Entrar';
  $('btn-cambiar').textContent = modoRegistro ? 'Ya tengo cuenta — entrar' : 'No tengo cuenta — registrarme';
  $('campos-registro').classList.toggle('oculto', !modoRegistro);
};

$('btn-auth').onclick = async () => {
  const email = $('email').value.trim(), password = $('password').value;
  const msg = $('auth-msg'); msg.className = 'msg';
  if (!email || !password) return mostrar(msg, 'err', 'Pon tu correo y contraseña.');
  $('btn-auth').disabled = true;
  try {
    if (modoRegistro) {
      const nombre = $('reg-nombre').value.trim();
      if (!nombre) return mostrar(msg, 'err', 'Pon tu nombre.');
      const { data, error } = await sb.auth.signUp({ email, password });
      if (error) throw error;
      // El perfil se crea al entrar (en entrar()), cuando ya hay sesión
      localStorage.setItem('lf_nombre', nombre);
      localStorage.setItem('lf_telefono', $('reg-telefono').value.trim());
      if (!data.session) {
        return mostrar(msg, 'ok', 'Cuenta creada. Revisa tu correo, confirma, y vuelve a entrar aquí.');
      }
    } else {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw error;
    }
    await entrar();
  } catch (e) {
    mostrar(msg, 'err', traducir(e.message));
  } finally { $('btn-auth').disabled = false; }
};

$('btn-salir').onclick = async (ev) => { ev.preventDefault(); await sb.auth.signOut(); location.reload(); };

function mostrar(el, tipo, texto) { el.className = 'msg ' + tipo; el.textContent = texto; }
function traducir(m) {
  if (/invalid login/i.test(m)) return 'Correo o contraseña incorrectos.';
  if (/already registered/i.test(m)) return 'Ese correo ya tiene cuenta. Entra con tu contraseña.';
  if (/at least 6/i.test(m)) return 'La contraseña necesita al menos 6 caracteres.';
  return m;
}

// ---------- App ----------
async function entrar() {
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return;
  $('vista-auth').classList.add('oculto');
  $('vista-app').classList.remove('oculto');

  let { data: perfil } = await sb.from('profiles').select('*').eq('id', user.id).maybeSingle();
  if (!perfil) {
    // Primera entrada: crea el perfil con lo guardado en el registro
    const nuevo = {
      id: user.id,
      nombre: localStorage.getItem('lf_nombre') || user.email.split('@')[0],
      telefono: localStorage.getItem('lf_telefono') || '',
    };
    await sb.from('profiles').insert(nuevo);
    perfil = nuevo;
  }
  $('saludo').textContent = perfil?.nombre || user.email;
  // Datos del beneficiario rellenos desde el perfil
  if (perfil) {
    $('ben-nombre').value = perfil.beneficiario_nombre || '';
    $('ben-telefono').value = perfil.beneficiario_telefono || '';
    $('ben-direccion').value = perfil.beneficiario_direccion || '';
    for (const k of FACTURACION) if (perfil.facturacion?.[k]) $('fac-' + k).value = perfil.facturacion[k];
    $('fac-acepto').checked = !!perfil.facturacion;
  }
  const { data: esAdmin } = await sb.rpc('puede_vender');
  $('ir-panel').classList.toggle('oculto', !esAdmin);
  await cargarMunicipios();
  await cargarCombos();
  await cargarPedidos();
}

async function cargarMunicipios() {
  const { data } = await sb.from('municipios').select('*').not('precio', 'is', null).order('id');
  municipios = data || [];
  $('ben-municipio').innerHTML = '<option value="">Municipio de entrega…</option>' + ['La Habana', 'Mayabeque'].map(prov =>
    `<optgroup label="${prov}">` + municipios.filter(m => m.provincia === prov).map(m =>
      `<option value="${m.id}">${m.nombre} — domicilio ${dinero(m.precio)}</option>`).join('') + '</optgroup>').join('');
  $('ben-municipio').value = localStorage.getItem('lf_municipio') || '';
}

async function cargarCombos() {
  const { data } = await sb.from('combos').select('*').eq('activo', true).order('orden');
  combos = data || [];
  $('lista-combos').innerHTML = combos.map(c => `
    <div class="combo" data-id="${c.id}">
      <div><strong>${c.nombre}</strong><div class="desc">${c.descripcion || ''} · + domicilio</div></div>
      <div class="precio">${dinero(precioCombo(c))}</div>
    </div>`).join('');
  document.querySelectorAll('.combo').forEach(el => el.onclick = () => {
    document.querySelectorAll('.combo').forEach(x => x.classList.remove('sel'));
    el.classList.add('sel');
    comboSel = combos.find(c => c.id == el.dataset.id);
    $('btn-pagar').disabled = false;
    actualizarTotal();
  });
}

$('btn-pagar').onclick = async () => {
  const msg = $('pago-msg'); msg.className = 'msg';
  if (!comboSel) return;
  const beneficiario = {
    beneficiario_nombre: $('ben-nombre').value.trim(),
    beneficiario_telefono: $('ben-telefono').value.trim(),
    beneficiario_direccion: $('ben-direccion').value.trim(),
  };
  if (!beneficiario.beneficiario_nombre || !beneficiario.beneficiario_direccion)
    return mostrar(msg, 'err', 'Pon el nombre y la dirección de entrega en Cuba.');
  const municipio_id = $('ben-municipio').value;
  if (!municipio_id) return mostrar(msg, 'err', 'Elige el municipio de entrega.');
  const facturacion = Object.fromEntries(FACTURACION.map(k => [k, $('fac-' + k).value.trim()]));
  if (Object.values(facturacion).some(v => !v))
    return mostrar(msg, 'err', 'Completa los datos del dueño de la tarjeta.');
  if (!$('fac-acepto').checked)
    return mostrar(msg, 'err', 'Marca la casilla de aceptación para continuar.');
  $('btn-pagar').disabled = true;
  mostrar(msg, 'ok', 'Creando tu cobro seguro…');
  try {
    // Guarda los datos en el perfil para la próxima vez
    const { data: { user } } = await sb.auth.getUser();
    await sb.from('profiles').update({ ...beneficiario, facturacion }).eq('id', user.id);

    const { data, error } = await sb.functions.invoke('crear-cobro', {
      body: { combo_id: comboSel.id, municipio_id, ...beneficiario, facturacion },
    });
    if (error || !data?.url) throw new Error(data?.error || error?.message || 'No se pudo crear el cobro.');
    location.href = data.url; // página de pago de TropiPay, ya rellena
  } catch (e) {
    mostrar(msg, 'err', e.message);
    $('btn-pagar').disabled = false;
  }
};

async function cargarPedidos() {
  const { data } = await sb.from('orders').select('*').order('created_at', { ascending: false }).limit(20);
  if (!data?.length) return;
  $('lista-pedidos').innerHTML = data.map(p => `
    <div class="pedido">
      <span>${p.combo_nombre}<br><small style="color:#a8a29e">${new Date(p.created_at).toLocaleDateString('es')} · ${p.reference || ''}</small></span>
      <span><strong>${Number(p.amount).toFixed(2)} ${p.currency}</strong> <span class="tag ${p.status}">${p.status}</span></span>
    </div>`).join('');
}

// Vuelta desde TropiPay: quien pagó con un enlace de WhatsApp no tiene cuenta
const vuelta = new URLSearchParams(location.search);
if (vuelta.get('pago')) {
  const aviso = document.createElement('div');
  aviso.className = 'card';
  aviso.textContent = vuelta.get('pago') === 'ok'
    ? `¡Gracias! Recibimos tu pago del pedido ${vuelta.get('ref') || ''}. Lo confirmamos y te escribimos por WhatsApp.`
    : `El pago del pedido ${vuelta.get('ref') || ''} no se completó. Escríbenos por WhatsApp y te ayudamos.`;
  $('vista-auth').before(aviso);
  $('vista-auth').classList.add('oculto');
}

entrar();
