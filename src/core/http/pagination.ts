import { z } from 'zod';

export const PAGINATION = {
  defaultPage: 1,
  maxPage: 1_000_000,
  defaultPageSize: 20,
  maxPageSize: 100,
} as const;

/**
 * Reusable page and size query. Modules extend it with their own explicit
 * filters and sort allowlist, for example `paginationQuerySchema.extend({ ... })`.
 */
export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(PAGINATION.maxPage).default(PAGINATION.defaultPage),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(PAGINATION.maxPageSize)
    .default(PAGINATION.defaultPageSize),
});

export type PaginationParams = z.output<typeof paginationQuerySchema>;

export const pageMetaSchema = z
  .object({
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1),
    total: z.number().int().min(0),
    totalPages: z.number().int().min(0),
  })
  .meta({ id: 'PageMeta' });

export type PageMeta = z.infer<typeof pageMetaSchema>;

export function buildPageMeta(params: PaginationParams, total: number): PageMeta {
  return {
    page: params.page,
    pageSize: params.pageSize,
    total,
    totalPages: Math.ceil(total / params.pageSize),
  };
}

/** Offset and limit for the persistence layer. Filters and sorting stay in each module. */
export function toSkipTake(params: PaginationParams): { skip: number; take: number } {
  return { skip: (params.page - 1) * params.pageSize, take: params.pageSize };
}
