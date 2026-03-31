const express     = require('express');
const router      = express.Router();
const requireAuth = require('../middleware/auth');
const { supabaseAdmin } = require('../services/supabase');

router.get('/me', requireAuth, async (req, res) => {
  try {
    const { data } = await supabaseAdmin
      .from('users')
      .select('id,email,display_name,avatar_url,is_premium,plan,premium_until')
      .eq('id', req.user.id).single();
    res.json({ user: data });
  } catch (err) {
    res.status(500).json({ error: 'Error al obtener perfil' });
  }
});

router.put('/profile', requireAuth, async (req, res) => {
  const { display_name, avatar_url } = req.body;
  try {
    const { data, error } = await supabaseAdmin
      .from('users')
      .update({ display_name, avatar_url, updated_at: new Date() })
      .eq('id', req.user.id)
      .select('id,email,display_name,avatar_url').single();
    if (error) throw error;
    res.json({ user: data });
  } catch (err) {
    res.status(500).json({ error: 'Error al actualizar perfil' });
  }
});

module.exports = router;
