// ai-assisted: S-06 and S-07, what the course page reads. Row level security decides which rows come back:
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
  file_path: string
}

export async function fetchCourses(client: SupabaseClient): Promise<Course[]> {
  const { data, error } = await client.from('courses').select('id, code, name').order('name')
  if (error) throw error
  return data
}

export async function fetchMaterials(client: SupabaseClient, courseId: string): Promise<Material[]> {
  const { data, error } = await client
    .from('materials')
    .select('id, kind, title, year, status, file_path')
    .eq('course_id', courseId)
    .order('year', { ascending: false })
    .order('title')
  if (error) throw error
  return data as Material[]
}

const LINK_SECONDS = 5 * 60

// Files are private. This link works for anyone who has it, but only for a few minutes.
export async function fetchFileUrl(client: SupabaseClient, path: string): Promise<string> {
  const { data, error } = await client.storage.from('materials').createSignedUrl(path, LINK_SECONDS)
  if (error) throw error
  return data.signedUrl
}
