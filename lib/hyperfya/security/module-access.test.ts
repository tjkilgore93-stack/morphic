import { describe, expect, it } from 'vitest'

import { authorizeHyperfyaModuleAccess } from './module-access'

const activeAccess = {
  userId: 'user-1',
  membershipStatus: 'active' as const,
  role: 'member' as const,
  moduleGrants: ['ai-studio', 'governance']
}

describe('authorizeHyperfyaModuleAccess', () => {
  it('denies missing identity and membership', () => {
    expect(
      authorizeHyperfyaModuleAccess({
        userId: null,
        access: activeAccess,
        moduleId: 'ai-studio'
      }).reason
    ).toBe('unauthenticated')

    expect(
      authorizeHyperfyaModuleAccess({
        userId: 'user-1',
        access: null,
        moduleId: 'ai-studio'
      }).reason
    ).toBe('membership-missing')
  })

  it('rejects a membership belonging to a different user', () => {
    expect(
      authorizeHyperfyaModuleAccess({
        userId: 'user-2',
        access: activeAccess,
        moduleId: 'ai-studio'
      }).reason
    ).toBe('membership-missing')
  })

  it('denies suspended or revoked memberships', () => {
    expect(
      authorizeHyperfyaModuleAccess({
        userId: 'user-1',
        access: { ...activeAccess, membershipStatus: 'suspended' },
        moduleId: 'ai-studio'
      }).reason
    ).toBe('membership-inactive')
  })

  it('requires an explicit grant even for an available module', () => {
    expect(
      authorizeHyperfyaModuleAccess({
        userId: 'user-1',
        access: { ...activeAccess, moduleGrants: [] },
        moduleId: 'ai-studio'
      }).reason
    ).toBe('grant-missing')
  })

  it('does not expose planned integrations', () => {
    expect(
      authorizeHyperfyaModuleAccess({
        userId: 'user-1',
        access: {
          ...activeAccess,
          moduleGrants: ['developer-studio']
        },
        moduleId: 'developer-studio'
      }).reason
    ).toBe('module-not-integrated')
  })

  it('requires a founder-approved record for governance', () => {
    const input = {
      userId: 'user-1',
      access: activeAccess,
      moduleId: 'governance'
    }

    expect(authorizeHyperfyaModuleAccess(input).reason).toBe(
      'approval-required'
    )
    expect(
      authorizeHyperfyaModuleAccess({
        ...input,
        approval: {
          moduleId: 'governance',
          status: 'pending',
          approvedByUserId: 'founder',
          approvedByRole: 'founder'
        }
      }).reason
    ).toBe('approval-invalid')
    expect(
      authorizeHyperfyaModuleAccess({
        ...input,
        approval: {
          moduleId: 'governance',
          status: 'approved',
          approvedByUserId: 'user-1',
          approvedByRole: 'founder'
        }
      }).reason
    ).toBe('approval-invalid')
  })

  it('rejects an approval from a non-founder administrator', () => {
    expect(
      authorizeHyperfyaModuleAccess({
        userId: 'user-1',
        access: activeAccess,
        moduleId: 'governance',
        approval: {
          moduleId: 'governance',
          status: 'approved',
          approvedByUserId: 'admin-2',
          approvedByRole: 'admin'
        }
      }).reason
    ).toBe('approval-invalid')
  })

  it('allows a granted module with founder approval', () => {
    expect(
      authorizeHyperfyaModuleAccess({
        userId: 'user-1',
        access: activeAccess,
        moduleId: 'governance',
        approval: {
          moduleId: 'governance',
          status: 'approved',
          approvedByUserId: 'founder',
          approvedByRole: 'founder'
        }
      })
    ).toEqual({ allowed: true, reason: 'allowed' })
  })

  it('allows the founder to enter Governance to administer approvals', () => {
    expect(
      authorizeHyperfyaModuleAccess({
        userId: 'founder-1',
        access: {
          userId: 'founder-1',
          membershipStatus: 'active',
          role: 'founder',
          moduleGrants: ['governance']
        },
        moduleId: 'governance'
      })
    ).toEqual({ allowed: true, reason: 'allowed' })
  })

  it('rejects approval records for a different module', () => {
    expect(
      authorizeHyperfyaModuleAccess({
        userId: 'user-1',
        access: activeAccess,
        moduleId: 'governance',
        approval: {
          moduleId: 'ai-studio',
          status: 'approved',
          approvedByUserId: 'founder',
          approvedByRole: 'founder'
        }
      }).reason
    ).toBe('approval-required')
  })
})
