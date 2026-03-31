const express     = require('express');
const router      = express.Router();
const requireAuth = require('../middleware/auth');
const { supabaseAdmin } = require('../services/supabase');
const { verifySubscription, cancelSubscription } = require('../services/paypal');

// POST /api/payments/activate-subscription
router.post('/activate-subscription', requireAuth, async (req, res) => {
  const { subscriptionId, plan } = req.body;
  if (!subscriptionId) return res.status(400).json({ error: 'subscriptionId requerido' });

  try {
    // 1. Verificar con PayPal usando PAYPAL_SECRET_KEY — nunca en el frontend
    const pp = await verifySubscription(subscriptionId);
    if (pp.status !== 'ACTIVE')
      return res.status(400).json({ error: `Suscripción no activa: ${pp.status}` });

    const nextBilling = pp.billing_info?.next_billing_time
      ? new Date(pp.billing_info.next_billing_time)
      : new Date(Date.now() + 31 * 24 * 60 * 60 * 1000);

    const premiumPlan = plan || 'monthly';
    const amount   = parseFloat(pp.billing_info?.last_payment?.amount?.value || '0');
    const currency = pp.billing_info?.last_payment?.amount?.currency_code || 'EUR';

    // 2. Guardar suscripción
    await supabaseAdmin.from('subscriptions').upsert({
      user_id: req.user.id, paypal_subscription_id: subscriptionId,
      status: 'active', plan: premiumPlan, amount, currency,
      started_at: new Date().toISOString(),
      next_billing_date: nextBilling.toISOString(),
      updated_at: new Date().toISOString()
    }, { onConflict: 'paypal_subscription_id' });

    // 3. Activar premium — SOLO service_role puede cambiar is_premium
    await supabaseAdmin.from('users').update({
      is_premium: true, plan: premiumPlan,
      premium_since: new Date().toISOString(),
      premium_until: nextBilling.toISOString(),
      updated_at: new Date().toISOString()
    }).eq('id', req.user.id);

    // 4. Log inmutable
    await supabaseAdmin.from('payment_events').insert({
      user_id: req.user.id, event_type: 'subscription.activated',
      payload: { subscriptionId, plan: premiumPlan, amount, currency },
      ip_address: req.ip
    });

    res.json({
      success: true,
      message: '¡Premium activado!',
      premium_until: nextBilling.toISOString(),
      plan: premiumPlan
    });
  } catch (err) {
    console.error('Error activando premium:', err.message);
    res.status(500).json({ error: 'Error al verificar el pago con PayPal' });
  }
});

// GET /api/payments/status
router.get('/status', requireAuth, async (req, res) => {
  try {
    const { data: user } = await supabaseAdmin
      .from('users').select('is_premium,plan,premium_until,premium_since')
      .eq('id', req.user.id).single();

    const isExpired = user?.premium_until && new Date(user.premium_until) < new Date();
    if (isExpired && user?.is_premium) {
      await supabaseAdmin.from('users')
        .update({ is_premium: false, plan: 'free', updated_at: new Date().toISOString() })
        .eq('id', req.user.id);
    }

    res.json({
      is_premium:    isExpired ? false : (user?.is_premium || false),
      plan:          isExpired ? 'free' : (user?.plan || 'free'),
      premium_until: user?.premium_until || null
    });
  } catch (err) {
    res.status(500).json({ error: 'Error al obtener estado premium' });
  }
});

// POST /api/payments/cancel-subscription
router.post('/cancel-subscription', requireAuth, async (req, res) => {
  try {
    const { data: sub } = await supabaseAdmin.from('subscriptions')
      .select('*').eq('user_id', req.user.id).eq('status', 'active').single();
    if (!sub) return res.status(404).json({ error: 'No hay suscripción activa' });

    await cancelSubscription(sub.paypal_subscription_id);

    await supabaseAdmin.from('subscriptions').update({
      status: 'cancelled', cancelled_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    }).eq('id', sub.id);

    await supabaseAdmin.from('users')
      .update({ plan: 'cancelled', updated_at: new Date().toISOString() })
      .eq('id', req.user.id);

    await supabaseAdmin.from('payment_events').insert({
      user_id: req.user.id, event_type: 'subscription.cancelled',
      payload: { subscriptionId: sub.paypal_subscription_id }, ip_address: req.ip
    });

    res.json({ success: true, message: 'Suscripción cancelada. Premium activo hasta fin del período.' });
  } catch (err) {
    res.status(500).json({ error: 'Error al cancelar suscripción' });
  }
});

// POST /api/payments/webhook — renovaciones automáticas de PayPal
router.post('/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
  try {
    const event = JSON.parse(req.body.toString());
    const type  = event.event_type;
    const subId = event.resource?.id;

    if (type === 'BILLING.SUBSCRIPTION.RENEWED') {
      const { data: sub } = await supabaseAdmin.from('subscriptions')
        .select('user_id').eq('paypal_subscription_id', subId).single();
      if (sub) {
        const next = new Date(event.resource.billing_info?.next_billing_time || Date.now() + 31*24*60*60*1000);
        await supabaseAdmin.from('users')
          .update({ premium_until: next.toISOString(), updated_at: new Date().toISOString() })
          .eq('id', sub.user_id);
        await supabaseAdmin.from('subscriptions')
          .update({ next_billing_date: next.toISOString(), updated_at: new Date().toISOString() })
          .eq('paypal_subscription_id', subId);
      }
    }

    if (['BILLING.SUBSCRIPTION.CANCELLED','BILLING.SUBSCRIPTION.EXPIRED'].includes(type)) {
      const { data: sub } = await supabaseAdmin.from('subscriptions')
        .select('user_id').eq('paypal_subscription_id', subId).single();
      if (sub) {
        await supabaseAdmin.from('users')
          .update({ is_premium: false, plan: 'free', updated_at: new Date().toISOString() })
          .eq('id', sub.user_id);
        await supabaseAdmin.from('subscriptions')
          .update({ status: 'cancelled', updated_at: new Date().toISOString() })
          .eq('paypal_subscription_id', subId);
      }
    }
    res.json({ received: true });
  } catch (err) {
    console.error('Webhook error:', err.message);
    res.status(500).json({ error: 'Webhook error' });
  }
});

module.exports = router;
