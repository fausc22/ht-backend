import type { RequestHandler } from 'express';
import { getRequestId } from '../../core/http/request-id.js';
import { sendCreated, sendOk } from '../../core/http/respond.js';
import { getValidated } from '../../core/http/validate.js';
import type {
  createMembershipBodySchema,
  membershipIdParamsSchema,
  membershipListQuerySchema,
  replaceMembershipRolesBodySchema,
} from './schemas.js';
import type { MembresiasService } from './service.js';

export function createMembresiasHandlers(service: MembresiasService) {
  const list: RequestHandler = (request, response, next) => {
    void (async () => {
      try {
        const context = request.companyContext!;
        const { query } = getValidated<{ query: typeof membershipListQuerySchema }>(request);
        const result = await service.list(context.companyId, query);
        sendOk(response, result.items, result.meta);
      } catch (error) {
        next(error);
      }
    })();
  };

  const getOne: RequestHandler = (request, response, next) => {
    void (async () => {
      try {
        const context = request.companyContext!;
        const { params } = getValidated<{ params: typeof membershipIdParamsSchema }>(request);
        sendOk(response, await service.getByPublicId(context.companyId, params.id));
      } catch (error) {
        next(error);
      }
    })();
  };

  const create: RequestHandler = (request, response, next) => {
    void (async () => {
      try {
        const context = request.companyContext!;
        const { body } = getValidated<{ body: typeof createMembershipBodySchema }>(request);
        const created = await service.link(context, body, getRequestId(response));
        sendCreated(response, created, `/api/v1/core/membresias/${created.id}`);
      } catch (error) {
        next(error);
      }
    })();
  };

  const activate: RequestHandler = (request, response, next) => {
    void (async () => {
      try {
        const context = request.companyContext!;
        const { params } = getValidated<{ params: typeof membershipIdParamsSchema }>(request);
        sendOk(response, await service.setActive(context, params.id, true, getRequestId(response)));
      } catch (error) {
        next(error);
      }
    })();
  };

  const deactivate: RequestHandler = (request, response, next) => {
    void (async () => {
      try {
        const context = request.companyContext!;
        const { params } = getValidated<{ params: typeof membershipIdParamsSchema }>(request);
        sendOk(
          response,
          await service.setActive(context, params.id, false, getRequestId(response)),
        );
      } catch (error) {
        next(error);
      }
    })();
  };

  const replaceRoles: RequestHandler = (request, response, next) => {
    void (async () => {
      try {
        const context = request.companyContext!;
        const { params, body } = getValidated<{
          params: typeof membershipIdParamsSchema;
          body: typeof replaceMembershipRolesBodySchema;
        }>(request);
        sendOk(
          response,
          await service.replaceRoles(context, params.id, body.roleIds, getRequestId(response)),
        );
      } catch (error) {
        next(error);
      }
    })();
  };

  return { list, getOne, create, activate, deactivate, replaceRoles };
}
