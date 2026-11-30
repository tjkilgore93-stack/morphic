'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { createWorkspaceAction } from '@/app/workspace/actions'

export function CreateWorkspaceForm() {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    const form = event.currentTarget
    const formData = new FormData(form)
    setPending(true)
    void createWorkspaceAction({ success: false }, formData)
      .then(result => {
        if (!result.success) {
          setError(result.error ?? 'Workspace could not be created.')
          return
        }
        form.reset()
        router.refresh()
      })
      .catch(() => {
        setError('Workspace could not be created. Please try again.')
      })
      .finally(() => setPending(false))
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row sm:items-end">
      <div className="min-w-0 flex-1 space-y-2">
        <label htmlFor="workspace-name" className="text-sm font-medium text-foreground">
          Workspace name
        </label>
        <Input
          id="workspace-name"
          name="name"
          placeholder="e.g. Dynafuse Operations"
          maxLength={160}
          required
          disabled={pending}
          autoComplete="organization"
        />
      </div>
      <Button type="submit" disabled={pending} className="min-h-11">
        {pending ? 'Creating…' : 'Create workspace'}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive sm:basis-full">
          {error}
        </p>
      )}
    </form>
  )
}