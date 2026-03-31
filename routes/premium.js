const express     = require('express');
const router      = express.Router();
const requireAuth = require('../middleware/auth');
const { supabaseAdmin } = require('../services/supabase');

router.get('/check', requireAuth, async (req, res) => {
  try {
    const { data: user } = await supabaseAdmin
      .from('users').select('is_premium,plan,premium_until')
      .eq('id', req.user.id).single();

    const ok = user?.is_premium && (!user.premium_until || new Date(user.premium_until) > new Date());
    res.json({
      is_premium: ok || false, plan: user?.plan || 'free',
      features: {
        unlimited_modules: ok, classroom_sync: ok,
        moodle_sync: ok, export_pdf: ok
      }
    });
  } catch (err) { res.status(500).json({ error: 'Error verificando premium' }); }
});

module.exports = router;
