const express     = require('express');
const router      = express.Router();
const requireAuth = require('../middleware/auth');
const { supabaseAdmin } = require('../services/supabase');

router.post('/', requireAuth, async (req, res) => {
  const { module_id, title, position } = req.body;
  if (!title?.trim() || !module_id) return res.status(400).json({ error: 'Faltan campos' });
  try {
    const { data, error } = await supabaseAdmin.from('ras')
      .insert({ module_id, user_id: req.user.id, title: title.trim(), position: position||0 })
      .select().single();
    if (error) throw error;
    res.status(201).json({ ra: data });
  } catch (err) { res.status(500).json({ error: 'Error al crear RA' }); }
});

router.put('/:id', requireAuth, async (req, res) => {
  const { title, position } = req.body;
  try {
    const { data, error } = await supabaseAdmin.from('ras')
      .update({ title, position }).eq('id', req.params.id).eq('user_id', req.user.id).select().single();
    if (error) throw error;
    res.json({ ra: data });
  } catch (err) { res.status(500).json({ error: 'Error al actualizar RA' }); }
});

router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const { error } = await supabaseAdmin.from('ras')
      .delete().eq('id', req.params.id).eq('user_id', req.user.id);
    if (error) throw error;
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: 'Error al eliminar RA' }); }
});

module.exports = router;
