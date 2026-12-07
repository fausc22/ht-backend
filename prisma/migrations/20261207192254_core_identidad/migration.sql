-- CreateTable
CREATE TABLE `empresas` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `id_publico` CHAR(36) NOT NULL,
    `codigo` VARCHAR(32) NOT NULL,
    `nombre` VARCHAR(160) NOT NULL,
    `razon_social` VARCHAR(200) NULL,
    `cuit` VARCHAR(11) NULL,
    `activo` BOOLEAN NOT NULL DEFAULT true,
    `creado_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `actualizado_en` DATETIME(3) NOT NULL,

    UNIQUE INDEX `empresas_id_publico_key`(`id_publico`),
    UNIQUE INDEX `empresas_codigo_key`(`codigo`),
    UNIQUE INDEX `empresas_cuit_key`(`cuit`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `usuarios` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `id_publico` CHAR(36) NOT NULL,
    `email` VARCHAR(254) NOT NULL,
    `nombre` VARCHAR(80) NOT NULL,
    `apellido` VARCHAR(80) NOT NULL,
    `hash_contrasena` VARCHAR(255) NULL,
    `credenciales_actualizadas_en` DATETIME(3) NULL,
    `activo` BOOLEAN NOT NULL DEFAULT true,
    `creado_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `actualizado_en` DATETIME(3) NOT NULL,

    UNIQUE INDEX `usuarios_id_publico_key`(`id_publico`),
    UNIQUE INDEX `usuarios_email_key`(`email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `membresias` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `id_publico` CHAR(36) NOT NULL,
    `usuario_id` BIGINT UNSIGNED NOT NULL,
    `empresa_id` BIGINT UNSIGNED NOT NULL,
    `activo` BOOLEAN NOT NULL DEFAULT true,
    `creado_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `actualizado_en` DATETIME(3) NOT NULL,

    UNIQUE INDEX `membresias_id_publico_key`(`id_publico`),
    INDEX `membresias_usuario_activo_idx`(`usuario_id`, `activo`),
    INDEX `membresias_empresa_activo_idx`(`empresa_id`, `activo`),
    UNIQUE INDEX `membresias_usuario_empresa_uq`(`usuario_id`, `empresa_id`),
    UNIQUE INDEX `membresias_id_empresa_uq`(`id`, `empresa_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `roles` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `id_publico` CHAR(36) NOT NULL,
    `empresa_id` BIGINT UNSIGNED NOT NULL,
    `codigo` VARCHAR(64) NOT NULL,
    `nombre` VARCHAR(120) NOT NULL,
    `activo` BOOLEAN NOT NULL DEFAULT true,
    `creado_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `actualizado_en` DATETIME(3) NOT NULL,

    UNIQUE INDEX `roles_id_publico_key`(`id_publico`),
    INDEX `roles_empresa_activo_idx`(`empresa_id`, `activo`),
    UNIQUE INDEX `roles_empresa_codigo_uq`(`empresa_id`, `codigo`),
    UNIQUE INDEX `roles_id_empresa_uq`(`id`, `empresa_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `permisos` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `codigo` VARCHAR(80) NOT NULL,
    `descripcion` VARCHAR(200) NOT NULL,

    UNIQUE INDEX `permisos_codigo_key`(`codigo`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `membresia_roles` (
    `membresia_id` BIGINT UNSIGNED NOT NULL,
    `rol_id` BIGINT UNSIGNED NOT NULL,
    `empresa_id` BIGINT UNSIGNED NOT NULL,

    INDEX `membresia_roles_empresa_membresia_idx`(`empresa_id`, `membresia_id`),
    PRIMARY KEY (`membresia_id`, `rol_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `rol_permisos` (
    `rol_id` BIGINT UNSIGNED NOT NULL,
    `permiso_id` BIGINT UNSIGNED NOT NULL,

    PRIMARY KEY (`rol_id`, `permiso_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- CreateTable
CREATE TABLE `administradores_tecnicos` (
    `usuario_id` BIGINT UNSIGNED NOT NULL,
    `creado_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`usuario_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- AddForeignKey
ALTER TABLE `membresias` ADD CONSTRAINT `membresias_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `membresias` ADD CONSTRAINT `membresias_empresa_id_fkey` FOREIGN KEY (`empresa_id`) REFERENCES `empresas`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `roles` ADD CONSTRAINT `roles_empresa_id_fkey` FOREIGN KEY (`empresa_id`) REFERENCES `empresas`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `membresia_roles` ADD CONSTRAINT `membresia_roles_membresia_id_empresa_id_fkey` FOREIGN KEY (`membresia_id`, `empresa_id`) REFERENCES `membresias`(`id`, `empresa_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `membresia_roles` ADD CONSTRAINT `membresia_roles_rol_id_empresa_id_fkey` FOREIGN KEY (`rol_id`, `empresa_id`) REFERENCES `roles`(`id`, `empresa_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `rol_permisos` ADD CONSTRAINT `rol_permisos_rol_id_fkey` FOREIGN KEY (`rol_id`) REFERENCES `roles`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `rol_permisos` ADD CONSTRAINT `rol_permisos_permiso_id_fkey` FOREIGN KEY (`permiso_id`) REFERENCES `permisos`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `administradores_tecnicos` ADD CONSTRAINT `administradores_tecnicos_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
