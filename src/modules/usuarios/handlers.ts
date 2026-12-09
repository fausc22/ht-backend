import type { RequestHandler } from 'express';
import { getRequestId } from '../../core/http/request-id.js';
import { sendCreated, sendOk } from '../../core/http/respond.js';
import { getValidated } from '../../core/http/validate.js';
import type {
  createUserBodySchema,
  updateUserBodySchema,
  userListQuerySchema,
  userPublicIdParamsSchema,
} from './schemas.js';
import type { UsuariosService } from './service.js';

export function createUsuariosHandlers(service: UsuariosService) {
  const list: RequestHandler = (request, response, next) => {
    void (async () => {
      try {
        const { query } = getValidated<{ query: typeof userListQuerySchema }>(request);
        const result = await service.list(query);
        sendOk(response, result.items, result.meta);
      } catch (error) {
        next(error);
      }
    })();
  };

  const getOne: RequestHandler = (request, response, next) => {
    void (async () => {
      try {
        const { params } = getValidated<{ params: typeof userPublicIdParamsSchema }>(request);
        sendOk(response, await service.getByPublicId(params.id));
      } catch (error) {
        next(error);
      }
    })();
  };

  const create: RequestHandler = (request, response, next) => {
    void (async () => {
      try {
        const identity = request.auth!;
        const { body } = getValidated<{ body: typeof createUserBodySchema }>(request);
        const created = await service.create(body, identity.userId, getRequestId(response));
        sendCreated(response, created, `/api/v1/admin/usuarios/${created.id}`);
      } catch (error) {
        next(error);
      }
    })();
  };

  const update: RequestHandler = (request, response, next) => {
    void (async () => {
      try {
        const identity = request.auth!;
        const { params, body } = getValidated<{
          params: typeof userPublicIdParamsSchema;
          body: typeof updateUserBodySchema;
        }>(request);
        sendOk(
          response,
          await service.update(params.id, body, identity.userId, getRequestId(response)),
        );
      } catch (error) {
        next(error);
      }
    })();
  };

  const activate: RequestHandler = (request, response, next) => {
    void (async () => {
      try {
        const identity = request.auth!;
        const { params } = getValidated<{ params: typeof userPublicIdParamsSchema }>(request);
        sendOk(
          response,
          await service.setActive(params.id, true, identity.userId, getRequestId(response)),
        );
      } catch (error) {
        next(error);
      }
    })();
  };

  const deactivate: RequestHandler = (request, response, next) => {
    void (async () => {
      try {
        const identity = request.auth!;
        const { params } = getValidated<{ params: typeof userPublicIdParamsSchema }>(request);
        sendOk(
          response,
          await service.setActive(params.id, false, identity.userId, getRequestId(response)),
        );
      } catch (error) {
        next(error);
      }
    })();
  };

  const revokeSessions: RequestHandler = (request, response, next) => {
    void (async () => {
      try {
        const identity = request.auth!;
        const { params } = getValidated<{ params: typeof userPublicIdParamsSchema }>(request);
        sendOk(
          response,
          await service.revokeSessions(params.id, identity.userId, getRequestId(response)),
        );
      } catch (error) {
        next(error);
      }
    })();
  };

  return { list, getOne, create, update, activate, deactivate, revokeSessions };
}
