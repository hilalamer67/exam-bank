// ai-assisted: S-14, what a course lecturer (or teaching assistant, decision 11) reads and decides.
// Row level security is what really blocks everyone else. This file only asks.
import type { SupabaseClient } from '@supabase/supabase-js'

export interface PendingMaterial {
  id: string
  kind: 'exam' | 'summary'
  title: string
  year: number
  file_path: string
  courses: { name: string }
}

export type Decision = 'approved' | 'rejected'

// null means this user does not teach any course, so there is nothing to review.
export async function fetchPendingReview(client: SupabaseClient): Promise<PendingMaterial[] | null> {
  const taught = await client.from('course_lecturers').select('course_id')
  if (taught.error) throw taught.error
  if (taught.data.length === 0) return null

  // The course filter leaves out the user's own uploads to courses they do not teach.
  const { data, error } = await client
    .from('materials')
    .select('id, kind, title, year, file_path, courses(name)')
    .eq('status', 'pending')
    .in('course_id', taught.data.map((row) => row.course_id))
    .order('created_at')
  if (error) throw error
  return data as unknown as PendingMaterial[]
}

// Returns false when the material is no longer waiting, for example because someone else decided first.
export async function reviewMaterial(client: SupabaseClient, id: string, decision: Decision): Promise<boolean> {
  const { data, error } = await client
    .from('materials')
    .update({ status: decision })
    .eq('id', id)
    .eq('status', 'pending')
    .select('id')
  if (error) throw error
  return data.length === 1
}
