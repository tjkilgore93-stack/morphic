'use server'

import { revalidatePath } from 'next/cache'

import { createWorkspace } from '@/lib/hyperfya/workspaces/repository'

export type WorkspaceActionResult = {
  success: boolean
  error?: string
}

export async function createWorkspaceAction(
  _previousState: WorkspaceActionResult,
  formData: FormData
): Promise<WorkspaceActionResult> {
  const name = String(formData.get('name') ?? '').trim()
  if (!name || name.length > 160) {
    return { success: false, error: 'Enter a workspace name (1–160 characters).' }
  }

  try {
    await createWorkspace(name)
    revalidatePath('/workspace')
    return { success: true }
  } catch (error) {
    console.error('Workspace creation failed:', error)
    return {
      success: false,
      error: 'Workspace could not be created. Check that you are signed in and the workspace database is available.'
    }
  }
}