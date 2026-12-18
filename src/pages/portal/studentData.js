import { supabase } from '../../lib/supabase.js';
import { must } from '../../lib/useLoad.js';

/** Everything a student's portal needs about their enrolments and batches. */
export async function loadStudentBase(userId) {
  const [enrollments, batches] = await Promise.all([
    supabase.from('enrollments').select('*').eq('student_id', userId).order('created_at', { ascending: false }).then(must),
    supabase.from('batches').select('*').then(must),
  ]);
  const paid = (enrollments || []).filter((e) => e.status === 'paid');
  const batchIds = [...new Set(paid.map((e) => e.batch_id).filter(Boolean))];
  const priv = batchIds.length ? must(await supabase.from('batch_private').select('*').in('batch_id', batchIds)) : [];
  const byId = Object.fromEntries((batches || []).map((b) => [b.id, b]));
  return { enrollments: enrollments || [], paid, batchIds, batches: byId, zoom: Object.fromEntries((priv || []).map((p) => [p.batch_id, p])) };
}
