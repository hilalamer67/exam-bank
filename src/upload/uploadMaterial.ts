// ai-assisted: T-03c, stores a new material: first the file, then the row that points to it.
import type { SupabaseClient } from '@supabase/supabase-js'

export interface NewMaterial {
  courseId: string
  kind: 'exam' | 'summary'
  title: string
  year: number
  file: File
}

export async function uploadMaterial(client: SupabaseClient, material: NewMaterial): Promise<void> {
  const { data, error: sessionError } = await client.auth.getSession()
  if (sessionError) throw sessionError
  if (!data.session) throw new Error('Not signed in')
  const userId = data.session.user.id

  // The database accepts only files in the uploader's own folder (T-03a).
  const path = `${userId}/${crypto.randomUUID()}.pdf`
  // supabase-js ignores `contentType` for a File and sends the file's own type, which some
  // browsers leave empty. The bucket would reject that, so the type is set on the data itself.
  const pdf = material.file.slice(0, material.file.size, 'application/pdf')
  const stored = await client.storage
    .from('materials')
    .upload(path, pdf, { contentType: 'application/pdf' })
  if (stored.error) throw stored.error

  // No status here: the database makes every new material pending, and rejects one that says otherwise.
  const { error } = await client.from('materials').insert({
    course_id: material.courseId,
    uploaded_by: userId,
    kind: material.kind,
    title: material.title,
    year: material.year,
    file_path: path,
  })
  if (error) throw error
}
