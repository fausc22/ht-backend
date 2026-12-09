-- CreateTable
CREATE TABLE `sesiones` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `usuario_id` BIGINT UNSIGNED NOT NULL,
    `hash_token` CHAR(64) NOT NULL,
    `creado_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `ultima_actividad_en` DATETIME(3) NOT NULL,
    `expira_en` DATETIME(3) NOT NULL,
    `revocada_en` DATETIME(3) NULL,
    `motivo_revocacion` VARCHAR(32) NULL,

    UNIQUE INDEX `sesiones_hash_token_key`(`hash_token`),
    INDEX `sesiones_usuario_revocada_idx`(`usuario_id`, `revocada_en`),
    INDEX `sesiones_expira_idx`(`expira_en`),
    PRIMARY KEY (`id`),
    CONSTRAINT `sesiones_revocacion_chk` CHECK (
      (`revocada_en` IS NULL AND `motivo_revocacion` IS NULL)
      OR (`revocada_en` IS NOT NULL AND `motivo_revocacion` IS NOT NULL)
    )
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- AddForeignKey
ALTER TABLE `sesiones` ADD CONSTRAINT `sesiones_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
