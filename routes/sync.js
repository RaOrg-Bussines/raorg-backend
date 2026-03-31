const express     = require('express');
const router      = express.Router();
const requireAuth = require('../middleware/auth');
const { supabaseAdmin } = require('../services/supabase');
const { syncClassroom } = require('../services/classroom');

router.post('/classroom', requireAuth, async (req, res) => {
  const { accessToken } = req.body;
  if (!accessToken) return res.status(400).json({ error: 'accessToken de Google requerido' });
  try {
    const result = await syncClassroom(req.user.id, accessToken);
    await supabaseAdmin.from('sync_configs').upsert({
      user_id: req.user.id, classroom_enabled: true,
      classroom_last_sync: new Date().toISOString(), updated_at: new Date().toISOString()
    }, { onConflict: 'user_id' });
    res.json({ success: true, synced: result,
      message: `Sincronizado: ${result.modules} módulos, ${result.tasks} tareas` });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Error en Classroom sync' });
  }
});

router.post('/moodle', requireAuth, async (req, res) => {
  const { moodleUrl, moodleToken } = req.body;
  if (!moodleUrl || !moodleToken)
    return res.status(400).json({ error: 'moodleUrl y moodleToken requeridos' });
  try {
    const fetch  = require('node-fetch');
    const base   = `${moodleUrl}/webservice/rest/server.php`;
    const p      = (fn, extra='') => `${base}?wstoken=${moodleToken}&moodlewsrestformat=json&wsfunction=${fn}${extra}`;

    const siteInfo = await (await fetch(p('core_webservice_get_site_info'))).json();
    if (siteInfo.exception) throw new Error(siteInfo.message);

    const courses = await (await fetch(p('core_enrol_get_users_courses', `&userid=${siteInfo.userid}`))).json();
    if (!Array.isArray(courses)) throw new Error('Respuesta de cursos inválida');

    let synced = { modules: 0, tasks: 0 };
    for (const course of courses) {
      const { data: mod } = await supabaseAdmin.from('modules').upsert({
        user_id: req.user.id, title: course.fullname||course.shortname,
        source: 'moodle', external_id: `moodle_${course.id}`,
        color: '#f98012', updated_at: new Date().toISOString()
      }, { onConflict: 'external_id' }).select().single();
      synced.modules++;

      const { data: ra } = await supabaseAdmin.from('ras').upsert({
        module_id: mod.id, user_id: req.user.id, title: 'General',
        external_id: `moodle_ra_${course.id}`
      }, { onConflict: 'external_id' }).select().single();

      const assignData = await (await fetch(p('mod_assign_get_assignments', `&courseids[0]=${course.id}`))).json();
      const assigns = assignData.courses?.[0]?.assignments || [];
      for (const a of assigns) {
        await supabaseAdmin.from('tasks').upsert({
          ra_id: ra.id, module_id: mod.id, user_id: req.user.id,
          title: a.name, description: a.intro||null,
          due_date: a.duedate ? new Date(a.duedate*1000).toISOString() : null,
          source: 'moodle', external_id: `moodle_assign_${a.id}`,
          external_url: `${moodleUrl}/mod/assign/view.php?id=${a.cmid}`,
          updated_at: new Date().toISOString()
        }, { onConflict: 'external_id' });
        synced.tasks++;
      }
    }
    await supabaseAdmin.from('sync_configs').upsert({
      user_id: req.user.id, moodle_enabled: true, moodle_url: moodleUrl,
      moodle_last_sync: new Date().toISOString(), updated_at: new Date().toISOString()
    }, { onConflict: 'user_id' });
    res.json({ success: true, synced, message: `Moodle: ${synced.modules} cursos, ${synced.tasks} tareas` });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Error en Moodle sync' });
  }
});

router.get('/config', requireAuth, async (req, res) => {
  try {
    const { data } = await supabaseAdmin.from('sync_configs')
      .select('classroom_enabled,classroom_last_sync,moodle_enabled,moodle_url,moodle_last_sync')
      .eq('user_id', req.user.id).single();
    res.json({ config: data || {} });
  } catch (err) { res.status(500).json({ error: 'Error al obtener config' }); }
});

module.exports = router;
