export { createRolesRouter, createPermisosRouter } from './routes.js';
export { RolesService } from './service.js';
export {
  roleSchema,
  permissionSchema,
  roleListQuerySchema,
  createRoleBodySchema,
  updateRoleBodySchema,
  replaceRolePermissionsBodySchema,
  roleIdParamsSchema,
} from './schemas.js';
