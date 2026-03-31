const fetch = require('node-fetch');

const PAYPAL_API = process.env.PAYPAL_MODE === 'live'
  ? 'https://api-m.paypal.com'
  : 'https://api-m.sandbox.paypal.com';

async function getPayPalToken() {
  const creds = Buffer.from(
    `${process.env.PAYPAL_CLIENT_ID}:${process.env.PAYPAL_SECRET_KEY}`
  ).toString('base64');

  const res  = await fetch(`${PAYPAL_API}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      'Authorization': `Basic ${creds}`,
      'Content-Type':  'application/x-www-form-urlencoded'
    },
    body: 'grant_type=client_credentials'
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`PayPal auth: ${data.error_description}`);
  return data.access_token;
}

async function verifySubscription(subscriptionId) {
  const token = await getPayPalToken();
  const res   = await fetch(
    `${PAYPAL_API}/v1/billing/subscriptions/${subscriptionId}`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  const data = await res.json();
  if (!res.ok) throw new Error(`PayPal verify: ${JSON.stringify(data)}`);
  return data;
}

async function cancelSubscription(subscriptionId, reason = 'Cancelado por el usuario') {
  const token = await getPayPalToken();
  const res   = await fetch(
    `${PAYPAL_API}/v1/billing/subscriptions/${subscriptionId}/cancel`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason })
    }
  );
  if (res.status !== 204 && !res.ok) {
    const data = await res.json();
    throw new Error(`Error cancelando: ${JSON.stringify(data)}`);
  }
  return true;
}

module.exports = { verifySubscription, cancelSubscription, getPayPalToken };
