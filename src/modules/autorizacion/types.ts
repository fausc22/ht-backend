import type { Request } from 'express';
import type { CorePermissionCode } from './catalog.js';

/**
 * Authorized company context built only after server-side checks.
 * Internal BIGINT identifiers must never be serialized as JSON numbers.
 */
export interface CompanyContext {
  readonly userId: bigint;
  readonly companyId: bigint;
  readonly membershipId: bigint;
  readonly companyPublicId: string;
  readonly membershipPublicId: string;
  readonly companyCode: string;
  readonly companyName: string;
  readonly permissions: ReadonlySet<string>;
  readonly technicalAdmin: boolean;
}

export interface AuthorizedCompanySummary {
  id: string;
  code: string;
  name: string;
  membershipId: string;
}

export interface AuthorizedContextDto {
  company: AuthorizedCompanySummary;
  permissions: CorePermissionCode[];
}

export const COMPANY_ID_HEADER = 'x-empresa-id';
export const COMPANY_ID_HEADER_NAME = 'X-Empresa-Id';

declare module 'express-serve-static-core' {
  interface Request {
    companyContext?: CompanyContext;
  }
}

export type CompanyAuthorizedRequest = Request & { companyContext: CompanyContext };
