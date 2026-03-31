const fetch = require('node-fetch');
const { supabaseAdmin } = require('./supabase');

const CL_API = 'https://classroom.googleapis.com/v1';

async function clGet(path, token) {
  const res = await fetch(`${CL_API}${path}`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  if (res.status === 401) throw new Error('Token de Google expirado');
  if (!res.ok) throw new Error(`Classroom ${res.status}: ${path}`);
  return res.json();
}

async function syncClassroom(userId, accessToken) {
  const result = { modules: 0, ras: 0, tasks: 0, errors: [] };

  const { courses = [] } = await clGet(
    '/courses?courseStates=ACTIVE&pageSize=20', accessToken
  );

  for (const course of courses) {
    try {
      const { data: mod } = await supabaseAdmin
        .from('modules')
        .upsert({
          user_id: userId, title: course.name,
          source: 'classroom', external_id: `cl_${course.id}`,
          color: '#4285f4', updated_at: new Date().toISOString()
        }, { onConflict: 'external_id' })
        .select().single();

      result.modules++;

      // Topics → RAs
      let defaultRaId = null;
      const { topic: topics = [] } = await clGet(
        `/courses/${course.id}/topics?pageSize=30`, accessToken
      ).catch(() => ({ topic: [] }));

      for (const topic of topics) {
        const { data: ra } = await supabaseAdmin.from('ras')
          .upsert({
            module_id: mod.id, user_id: userId, title: topic.name,
            external_id: `cl_topic_${topic.topicId}`, updated_at: new Date().toISOString()
          }, { onConflict: 'external_id' })
          .select().single();
        if (ra && !defaultRaId) defaultRaId = ra.id;
        result.ras++;
      }

      if (!defaultRaId) {
        const { data: ra } = await supabaseAdmin.from('ras')
          .insert({ module_id: mod.id, user_id: userId, title: 'General' })
          .select().single();
        defaultRaId = ra?.id;
      }

      // CourseWork → Tasks
      const { courseWork: works = [] } = await clGet(
        `/courses/${course.id}/courseWork?pageSize=50`, accessToken
      ).catch(() => ({ courseWork: [] }));

      for (const work of works) {
        let dueDate = null;
        if (work.dueDate) {
          const d = work.dueDate;
          dueDate = new Date(d.year, (d.month||1)-1, d.day||1).toISOString();
        }
        await supabaseAdmin.from('tasks').upsert({
          ra_id: defaultRaId, module_id: mod.id, user_id: userId,
          title: work.title, description: work.description || null,
          due_date: dueDate, source: 'classroom',
          external_id: `cl_work_${work.id}`,
          external_url: work.alternateLink || null,
          updated_at: new Date().toISOString()
        }, { onConflict: 'external_id' });
        result.tasks++;
      }
    } catch (err) {
      result.errors.push(`${course.name}: ${err.message}`);
    }
  }
  return result;
}

module.exports = { syncClassroom };
