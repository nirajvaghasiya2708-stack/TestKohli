// admin-users: single-file version for pasting into Supabase → Edge Functions → Deploy a new function → Via editor.
// Same code as supabase/functions/admin-users (shared helpers copied in). Function name must be exactly: admin-users
import { createClient } from 'jsr:@supabase/supabase-js@2';

// ---- from _shared/cors.ts ----
// Shared CORS headers so the website can call these functions from the browser.
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function env(name: string, fallback = ''): string {
  return Deno.env.get(name) ?? fallback;
}

// ---- admin-users ----
// Main admins manage team accounts here (this needs the secret service key, so it runs on the server).
//  { action: 'create', email, full_name, password, role: 'tutor' | 'admin', batch_ids?: string[] }
//  { action: 'remove', user_id }              → turns the person back into a normal (student) account
//  { action: 'set_password', user_id, password }
//  { action: 'suspend', user_id, suspended: true | false } → blocks or reopens an account (also blocks sign-in)

const MAX_ADMINS = 3;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const url = env('SUPABASE_URL');
  const db = createClient(url, env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
  const caller = createClient(url, env('SUPABASE_ANON_KEY'), {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } }, auth: { persistSession: false },
  });
  const { data: u } = await caller.auth.getUser();
  if (!u?.user) return json({ error: 'Please log in' }, 401);
  const { data: me } = await db.from('profiles').select('role').eq('id', u.user.id).single();
  if (me?.role !== 'admin') return json({ error: 'Only main admins can do this' }, 403);

  let body: Record<string, any>;
  try { body = await req.json(); } catch { return json({ error: 'Invalid request' }, 400); }

  try {
    if (body.action === 'create') {
      const email = String(body.email ?? '').trim().toLowerCase();
      const role = body.role === 'admin' ? 'admin' : 'tutor';
      const fullName = String(body.full_name ?? '').trim();
      if (!fullName || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: 'Enter a name and a valid email' }, 400);
      if (role === 'admin') {
        const { count } = await db.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'admin');
        if ((count ?? 0) >= MAX_ADMINS) return json({ error: `You can have at most ${MAX_ADMINS} main admins` }, 400);
      }
      let userId: string | undefined;
      const { data: existing } = await db.from('profiles').select('id, role').eq('email', email).maybeSingle();
      if (existing) {
        if (existing.role !== 'student') return json({ error: 'This person is already on the team' }, 400);
        userId = existing.id;
      } else {
        const pw = String(body.password ?? '');
        if (pw.length < 8) return json({ error: 'The temporary password must have at least 8 characters' }, 400);
        const { data: created, error } = await db.auth.admin.createUser({
          email, password: pw, email_confirm: true, user_metadata: { full_name: fullName },
        });
        if (error || !created.user) return json({ error: error?.message ?? 'Could not create the account' }, 400);
        userId = created.user.id;
      }
      await db.from('profiles').update({ role, full_name: fullName }).eq('id', userId);
      if (role === 'tutor') {
        await db.from('tutor_permissions').upsert({ tutor_id: userId, library: true, upload: true, zoom: true, roster: true, tasks: true });
        const ids: string[] = Array.isArray(body.batch_ids) ? body.batch_ids : [];
        if (ids.length) await db.from('batch_tutors').upsert(ids.map((b) => ({ batch_id: b, tutor_id: userId })));
      }
      return json({ ok: true, user_id: userId, existing: !!existing });
    }

    if (body.action === 'remove') {
      if (body.user_id === u.user.id) return json({ error: "You can't remove yourself" }, 400);
      await db.from('batch_tutors').delete().eq('tutor_id', body.user_id);
      await db.from('tutor_permissions').delete().eq('tutor_id', body.user_id);
      await db.from('profiles').update({ role: 'student' }).eq('id', body.user_id);
      return json({ ok: true });
    }

    if (body.action === 'set_password') {
      if (String(body.password ?? '').length < 8) return json({ error: 'Use at least 8 characters' }, 400);
      const { error } = await db.auth.admin.updateUserById(body.user_id, { password: body.password });
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }
    if (body.action === 'suspend') {
      if (body.user_id === u.user.id) return json({ error: "You can't suspend yourself" }, 400);
      const on = body.suspended === true;
      const { data: target } = await db.from('profiles').select('role').eq('id', body.user_id).maybeSingle();
      if (!target) return json({ error: 'Account not found' }, 404);
      if (on && target.role === 'admin') return json({ error: 'Remove admin rights first, then suspend' }, 400);
      const { error } = await db.auth.admin.updateUserById(body.user_id, { ban_duration: on ? '876000h' : 'none' });
      if (error) return json({ error: error.message }, 400);
      await db.from('profiles').update({ suspended: on }).eq('id', body.user_id);
      return json({ ok: true });
    }
    return json({ error: 'Unknown action' }, 400);
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});
