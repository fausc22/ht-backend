-- AlterTable
ALTER TABLE `usuarios` ADD COLUMN `debe_cambiar_contrasena` BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE `eventos_auditoria` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `id_publico` CHAR(36) NOT NULL,
    `actor_usuario_id` BIGINT UNSIGNED NULL,
    `empresa_id` BIGINT UNSIGNED NULL,
    `accion` VARCHAR(80) NOT NULL,
    `recurso_tipo` VARCHAR(64) NOT NULL,
    `recurso_id_publico` CHAR(36) NULL,
    `antes` JSON NULL,
    `despues` JSON NULL,
    `request_id` VARCHAR(64) NOT NULL,
    `ocurrido_en` DATETIME(3) NOT NULL,

    UNIQUE INDEX `eventos_auditoria_id_publico_key`(`id_publico`),
    INDEX `eventos_auditoria_empresa_fecha_idx`(`empresa_id`, `ocurrido_en`),
    INDEX `eventos_auditoria_actor_fecha_idx`(`actor_usuario_id`, `ocurrido_en`),
    INDEX `eventos_auditoria_accion_fecha_idx`(`accion`, `ocurrido_en`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- AddForeignKey
ALTER TABLE `eventos_auditoria` ADD CONSTRAINT `eventos_auditoria_actor_usuario_id_fkey` FOREIGN KEY (`actor_usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `eventos_auditoria` ADD CONSTRAINT `eventos_auditoria_empresa_id_fkey` FOREIGN KEY (`empresa_id`) REFERENCES `empresas`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
