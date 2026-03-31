const express     = require('express');
const router      = express.Router();
const requireAuth = require('../middleware/auth');
const { supabaseAdmin } = require('../services/supabase');

router.get('/', requireAuth, async (req, res) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('modules')
      .select(`id,title,color,position,source,external_id,created_at,
        ras(id,title,position,
          tasks(id,title,status,due_date,priority,source,external_url,tags,description,position))`)
      .eq('user_id', req.user.id)
      .order('position', { ascending: true });
    if (error) throw error;
    res.json({ modules: data });
  } catch (err) { res.status(500).json({ error: 'Error al obtener módulos' }); }
});

router.post('/', requireAuth, async (req, res) => {
  const { title, color, position } = req.body;
  if (!title?.trim()) return res.status(400).json({ error: 'Título obligatorio' });
  try {
    const { data, error } = await supabaseAdmin.from('modules')
      .insert({ user_id: req.user.id, title: title.trim(), color: color||'#007bff', position: position||0, source: 'manual' })
      .select().single();
    if (error) throw error;
    res.status(201).json({ module: data });
  } catch (err) { res.status(500).json({ error: 'Error al crear módulo' }); }
});

router.put('/:id', requireAuth, async (req, res) => {
  const updates = {};
  for (const k of ['title','color','position']) if (req.body[k]!==undefined) updates[k]=req.body[k];
  updates.updated_at = new Date().toISOString();
  try {
    const { data, error } = await supabaseAdmin.from('modules')
      .update(updates).eq('id', req.params.id).eq('user_id', req.user.id).select().single();
    if (error) throw error;
    if (!data) return res.status(404).json({ error: 'Módulo no encontrado' });
    res.json({ module: data });
  } catch (err) { res.status(500).json({ error: 'Error al actualizar módulo' }); }
});

router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const { error } = await supabaseAdmin.from('modules')
      .delete().eq('id', req.params.id).eq('user_id', req.user.id);
    if (error) throw error;
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: 'Error al eliminar módulo' }); }
});

module.exports = router;
