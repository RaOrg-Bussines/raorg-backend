const express     = require('express');
const router      = express.Router();
const requireAuth = require('../middleware/auth');
const { supabaseAdmin } = require('../services/supabase');

router.get('/', requireAuth, async (req, res) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('tasks')
      .select('*,ra:ras(id,title),module:modules(id,title,color)')
      .eq('user_id', req.user.id)
      .order('due_date', { ascending: true, nullsFirst: false });
    if (error) throw error;
    res.json({ tasks: data });
  } catch (err) { res.status(500).json({ error: 'Error al obtener tareas' }); }
});

router.post('/', requireAuth, async (req, res) => {
  const { ra_id, module_id, title, description, due_date, priority, tags, position } = req.body;
  if (!title?.trim()) return res.status(400).json({ error: 'Título obligatorio' });
  if (!ra_id || !module_id) return res.status(400).json({ error: 'ra_id y module_id obligatorios' });
  try {
    const { data, error } = await supabaseAdmin.from('tasks')
      .insert({
        ra_id, module_id, user_id: req.user.id,
        title: title.trim(), description: description||null,
        due_date: due_date||null, priority: priority||'normal',
        tags: tags||[], position: position||0
      }).select().single();
    if (error) throw error;
    res.status(201).json({ task: data });
  } catch (err) { res.status(500).json({ error: 'Error al crear tarea' }); }
});

router.put('/:id', requireAuth, async (req, res) => {
  const allowed = ['title','description','due_date','status','priority','tags','position','ra_id'];
  const updates = { updated_at: new Date().toISOString() };
  for (const k of allowed) if (req.body[k] !== undefined) updates[k] = req.body[k];
  try {
    const { data, error } = await supabaseAdmin.from('tasks')
      .update(updates).eq('id', req.params.id).eq('user_id', req.user.id).select().single();
    if (error) throw error;
    if (!data) return res.status(404).json({ error: 'Tarea no encontrada' });
    res.json({ task: data });
  } catch (err) { res.status(500).json({ error: 'Error al actualizar tarea' }); }
});

router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const { error } = await supabaseAdmin.from('tasks')
      .delete().eq('id', req.params.id).eq('user_id', req.user.id);
    if (error) throw error;
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: 'Error al eliminar tarea' }); }
});

module.exports = router;
