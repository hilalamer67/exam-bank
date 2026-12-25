// ai-assisted: S-06, what the course page reads. Row level security decides which rows come back:
// approved material for everyone, pending or rejected only for its uploader and the course's lecturers.
import type { SupabaseClient } from '@supabase/supabase-js'

export interface Course {
  id: string
  code: string
  name: string
}

export interface Material {
  id: string
  kind: 'exam' | 'summary'
  title: string
  year: number
  status: 'pending' | 'approved' | 'rejected'
}

export async function fetchCourses(client: SupabaseClient): Promise<Course[]> {
  const { data, error } = await client.from('courses').select('id, code, name').order('name')
  if (error) throw error
  return data
}

export async function fetchMaterials(client: SupabaseClient, courseId: string): Promise<Material[]> {
  const { data, error } = await client
    .from('materials')
    .select('id, kind, title, year, status')
    .eq('course_id', courseId)
    .order('year', { ascending: false })
    .order('title')
  if (error) throw error
  return data as Material[]
}
