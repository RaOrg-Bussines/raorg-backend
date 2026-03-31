const { supabaseAdmin } = require('../services/supabase');

module.exports = async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer '))
      return res.status(401).json({ error: 'Token requerido' });

    const token = header.split(' ')[1];
    const { data: { user }, error } = await supabaseAdmin.auth.getUser(token);

    if (error || !user)
      return res.status(401).json({ error: 'Sesión inválida o expirada' });

    req.user  = user;
    req.token = token;
    next();
  } catch (err) {
    res.status(401).json({ error: 'No autorizado' });
  }
};
