import type { RequestHandler } from 'express';
import { getRequestId } from '../../core/http/request-id.js';
import { sendCreated, sendOk } from '../../core/http/respond.js';
import { getValidated } from '../../core/http/validate.js';
import type {
  createRoleBodySchema,
  replaceRolePermissionsBodySchema,
  roleIdParamsSchema,
  roleListQuerySchema,
  updateRoleBodySchema,
} from './schemas.js';
import type { RolesService } from './service.js';

export function createRolesHandlers(service: RolesService) {
  const list: RequestHandler = (request, response, next) => {
    void (async () => {
      try {
        const context = request.companyContext!;
        const { query } = getValidated<{ query: typeof roleListQuerySchema }>(request);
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
        const { params } = getValidated<{ params: typeof roleIdParamsSchema }>(request);
        sendOk(response, await service.getByPublicId(context.companyId, params.id));
      } catch (error) {
        next(error);
      }
    })();
  };

  const listPermissions: RequestHandler = (_request, response, next) => {
    try {
      sendOk(response, service.listCatalog());
    } catch (error) {
      next(error);
    }
  };

  const create: RequestHandler = (request, response, next) => {
    void (async () => {
      try {
        const context = request.companyContext!;
        const { body } = getValidated<{ body: typeof createRoleBodySchema }>(request);
        const created = await service.create(context, body, getRequestId(response));
        sendCreated(response, created, `/api/v1/core/roles/${created.id}`);
      } catch (error) {
        next(error);
      }
    })();
  };

  const update: RequestHandler = (request, response, next) => {
    void (async () => {
      try {
        const context = request.companyContext!;
        const { params, body } = getValidated<{
          params: typeof roleIdParamsSchema;
          body: typeof updateRoleBodySchema;
        }>(request);
        sendOk(response, await service.update(context, params.id, body, getRequestId(response)));
      } catch (error) {
        next(error);
      }
    })();
  };

  const activate: RequestHandler = (request, response, next) => {
    void (async () => {
      try {
        const context = request.companyContext!;
        const { params } = getValidated<{ params: typeof roleIdParamsSchema }>(request);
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
        const { params } = getValidated<{ params: typeof roleIdParamsSchema }>(request);
        sendOk(
          response,
          await service.setActive(context, params.id, false, getRequestId(response)),
        );
      } catch (error) {
        next(error);
      }
    })();
  };

  const replacePermissions: RequestHandler = (request, response, next) => {
    void (async () => {
      try {
        const context = request.companyContext!;
        const { params, body } = getValidated<{
          params: typeof roleIdParamsSchema;
          body: typeof replaceRolePermissionsBodySchema;
        }>(request);
        sendOk(
          response,
          await service.replacePermissions(
            context,
            params.id,
            body.permissionCodes,
            getRequestId(response),
          ),
        );
      } catch (error) {
        next(error);
      }
    })();
  };

  return {
    list,
    getOne,
    listPermissions,
    create,
    update,
    activate,
    deactivate,
    replacePermissions,
  };
}
