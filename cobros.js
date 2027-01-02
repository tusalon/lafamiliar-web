// Cómo va TropiPay, según los pedidos: no hay aviso oficial, así que se mira quién llegó a pagar y quién se quedó a medias.
const ESPERA_MIN = 15, VENTANA_H = 72, PRUEBA_MIN = 5, PRUEBA = 'Prueba TropiPay';
const quienPaga = (p) => String(p.facturacion?.phone ?? '').replace(/\D/g, '').slice(-10) || p.user_id || String(p.id);

// rojo: 3 personas distintas sin pagar en 72 h y nadie pagó después. Sigue así hasta que entre un pago en esa moneda
// La prueba hecha desde el panel manda: si pasaron 5 minutos y no se pagó, rojo; si se paga, es un pago más y queda verde
// Un pedido anulado porque el cliente pagó con otro enlace sigue contando: en esa moneda no pudo
// amarillo: 2 personas. verde: el último pago es reciente. gris: no hay datos para saberlo
function estadoCobro(pedidos, moneda, ahora = Date.now()) {
  const mios = pedidos.filter(p => p.currency === moneda);
  const ultimo = Math.max(0, ...mios.filter(p => p.paid_at).map(p => Date.parse(p.paid_at)).filter(t => t <= ahora));
  const parados = mios.filter(p => (p.status === 'pendiente' || p.anulado_por) && p.combo_nombre !== PRUEBA).map(p => ({ t: Date.parse(p.created_at), q: quienPaga(p) }))
    .filter(p => p.t > ultimo && ahora - p.t > ESPERA_MIN * 6e4).sort((a, b) => a.t - b.t);
  const juntos = Math.max(0, ...parados.map(a => new Set(parados.filter(b => b.t >= a.t && b.t - a.t <= VENTANA_H * 36e5).map(b => b.q)).size));
  const prueba = mios.filter(p => p.combo_nombre === PRUEBA && p.status === 'pendiente' && Date.parse(p.created_at) > ultimo)
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))[0];
  const fallo = !!prueba && ahora - Date.parse(prueba.created_at) > PRUEBA_MIN * 6e4;
  const color = fallo || juntos >= 3 ? 'rojo' : juntos === 2 ? 'amarillo' : ahora - ultimo <= VENTANA_H * 36e5 ? 'verde' : 'gris';
  return { color, ultimo: ultimo || null, personas: new Set(parados.map(p => p.q)).size, prueba: prueba ? { id: prueba.id, t: Date.parse(prueba.created_at), fallo } : null };
}
if (typeof module !== 'undefined') module.exports = { estadoCobro, PRUEBA };
