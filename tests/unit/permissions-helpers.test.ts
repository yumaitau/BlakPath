import { describe, expect, it } from 'vitest';
import {
  allow,
  can,
  deny,
  not,
  requirePolicy,
  subjectFromContext,
  type Subject,
} from '@/lib/permissions/check';
import { AuthorizationError, isAuthorizationError } from '@/lib/permissions/errors';
import {
  isApplicantOnlyRoleSet,
  isRoleAssignableToOrganisation,
} from '@/lib/permissions/roles';
import {
  accessLabel,
  denyActorFor,
  denyActorLabel,
  denyStatusesFor,
  isMutating,
  roleSatisfies,
  type Gate,
  type RouteMatrixEntry,
} from '@/lib/permissions/route-matrix';
import type { TenantContext } from '@/lib/tenancy/context';

const subject: Subject = { userId: 'u1', permissions: new Set<string>() };

describe('policy combinators', () => {
  it('allow, deny and not evaluate as expected', () => {
    expect(can(allow(), subject, null)).toBe(true);
    expect(can(deny(), subject, null)).toBe(false);
    expect(can(not(deny()), subject, null)).toBe(true);
    expect(() => requirePolicy(allow(), subject, null)).not.toThrow();
    expect(() => requirePolicy(deny(), subject, null)).toThrow(AuthorizationError);
  });

  it('builds a subject from a tenant context', () => {
    const permissions = new Set<string>(['x']);
    const ctx = { userId: 'u2', permissions } as unknown as TenantContext;
    expect(subjectFromContext(ctx)).toEqual({ userId: 'u2', permissions });
  });

  it('recognises authorization errors, including cross-realm ones', () => {
    expect(isAuthorizationError(new AuthorizationError('POLICY_DENIED'))).toBe(true);
    expect(isAuthorizationError({ isAuthorizationError: true })).toBe(true);
    expect(isAuthorizationError({})).toBe(false);
    expect(isAuthorizationError(null)).toBe(false);
  });
});

describe('role helpers', () => {
  it('detects applicant-only role sets', () => {
    expect(isApplicantOnlyRoleSet([])).toBe(false);
    expect(isApplicantOnlyRoleSet(['applicant'])).toBe(true);
    expect(isApplicantOnlyRoleSet(['applicant', 'applicant-representative'])).toBe(true);
    expect(isApplicantOnlyRoleSet(['applicant', 'organisation-admin'])).toBe(false);
  });

  it('decides role assignability per organisation', () => {
    const base = { isSystem: false, slug: 'custom' };
    expect(
      isRoleAssignableToOrganisation(
        { ...base, organisationId: 'o1', slug: 'platform-operator' },
        'o1',
      ),
    ).toBe(false);
    expect(isRoleAssignableToOrganisation({ ...base, organisationId: 'o1' }, 'o1')).toBe(
      true,
    );
    expect(isRoleAssignableToOrganisation({ ...base, organisationId: 'o2' }, 'o1')).toBe(
      false,
    );
    expect(
      isRoleAssignableToOrganisation(
        { ...base, organisationId: null, isSystem: true },
        'o1',
      ),
    ).toBe(true);
    expect(isRoleAssignableToOrganisation({ ...base, organisationId: null }, 'o1')).toBe(
      false,
    );
  });
});

describe('route matrix helpers', () => {
  const kinds = [
    'platform-operator',
    'member',
    'session',
    'public',
    'webhook-secret',
    'api-key',
    'scim',
    'bearer-token',
    'verification-code',
    'auth',
  ] as const;
  const entryFor = (gate: Gate): RouteMatrixEntry => ({
    method: 'GET',
    path: '/x',
    gate,
  });

  it('labels, classifies and derives deny probes for every gate kind', () => {
    for (const kind of kinds) {
      const entry = entryFor({ kind } as Gate);
      expect(accessLabel(entry).length).toBeGreaterThan(0);
      expect(Array.isArray(denyStatusesFor(entry))).toBe(true);
      const actor = denyActorFor(entry);
      expect(denyActorLabel(actor).length).toBeGreaterThan(0);
    }
    const any = entryFor({ kind: 'any', permissions: ['applications.read'] as never });
    expect(accessLabel(any)).toContain('applications.read');
    expect(denyActorFor(any)?.type).toBe('role');
    expect(denyActorLabel(null)).toBe('—');
    expect(denyActorLabel({ type: 'revoked' })).toBe('revoked membership');
    expect(denyActorLabel({ type: 'anonymous' })).toBe('anonymous');
    expect(denyActorLabel({ type: 'uncredentialed' })).toBe('no credential');
    expect(isMutating({ method: 'POST' })).toBe(true);
    expect(isMutating({ method: 'GET' })).toBe(false);
    expect(roleSatisfies('applicant', { kind: 'scim' })).toBe(false);
  });
});

describe('withConstantTime default sleep', () => {
  it('pads using the real timer when no sleep is injected', async () => {
    const { withConstantTime } = await import('@/lib/auth/reset-timing');
    const start = Date.now();
    await expect(withConstantTime(20, async () => 'ok')).resolves.toBe('ok');
    expect(Date.now() - start).toBeGreaterThanOrEqual(15);
  });
});
