// routes/payments-verify.js
// Ruta pública — verifica una suscripción de PayPal con la secret key
// No requiere auth de Supabase — funciona con tu Firebase existente

const express = require('express');
const router  = express.Router();
const { verifySubscription } = require('../services/paypal');

/**
 * POST /api/payments/verify-subscription
 * Llamado desde indexpayments.html tras el onApprove de PayPal.
 * Verifica con la SECRET KEY (solo existe en el servidor) que el pago es real.
 * Devuelve { verified, status, amount, currency }
 * El frontend usa este resultado para escribir en Firestore.
 */
router.post('/verify-subscription', async (req, res) => {
  const { subscriptionId } = req.body;

  if (!subscriptionId || typeof subscriptionId !== 'string') {
    return res.status(400).json({ verified: false, error: 'subscriptionId requerido' });
  }

  // Validar formato básico de ID de PayPal (empieza por I-)
  if (!subscriptionId.startsWith('I-') || subscriptionId.length < 10) {
    return res.status(400).json({ verified: false, error: 'subscriptionId inválido' });
  }

  try {
    // Verificar con la API de PayPal usando PAYPAL_SECRET_KEY
    const ppData = await verifySubscription(subscriptionId);

    const isActive = ppData.status === 'ACTIVE';

    res.json({
      verified:  isActive,
      status:    ppData.status,
      amount:    ppData.billing_info?.last_payment?.amount?.value    || null,
      currency:  ppData.billing_info?.last_payment?.amount?.currency_code || 'EUR',
      planId:    ppData.plan_id || null,
      nextBillingDate: ppData.billing_info?.next_billing_time || null
    });

  } catch (err) {
    console.error('Error verificando suscripción PayPal:', err.message);
    res.status(500).json({
      verified: false,
      error: 'No se pudo verificar el pago con PayPal'
    });
  }
});

module.exports = router;
