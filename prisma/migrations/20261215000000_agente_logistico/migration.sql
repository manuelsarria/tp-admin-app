-- Agente logístico: correos preparados por la IA (aprobación humana) y corridas
CREATE TABLE IF NOT EXISTS "agente_correos" (
  "id" TEXT NOT NULL,
  "tipo" TEXT NOT NULL,
  "estado" TEXT NOT NULL DEFAULT 'PENDIENTE',
  "clave" TEXT NOT NULL,
  "embarqueKind" TEXT NOT NULL,
  "embarqueId" TEXT NOT NULL,
  "contenedorId" TEXT,
  "numero" TEXT NOT NULL,
  "cliente" TEXT NOT NULL,
  "destinatarios" TEXT[],
  "asunto" TEXT NOT NULL,
  "html" TEXT NOT NULL,
  "notaAgente" TEXT,
  "eta" TIMESTAMP(3),
  "error" TEXT,
  "ejecucionId" TEXT,
  "creadoAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "revisadoAt" TIMESTAMP(3),
  "revisadoPor" TEXT,
  CONSTRAINT "agente_correos_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "agente_correos_clave_key" ON "agente_correos"("clave");
CREATE INDEX IF NOT EXISTS "agente_correos_estado_creadoAt_idx" ON "agente_correos"("estado", "creadoAt");
CREATE INDEX IF NOT EXISTS "agente_correos_embarqueKind_embarqueId_idx" ON "agente_correos"("embarqueKind", "embarqueId");

CREATE TABLE IF NOT EXISTS "agente_ejecuciones" (
  "id" TEXT NOT NULL,
  "iniciadoAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "terminadoAt" TIMESTAMP(3),
  "origen" TEXT NOT NULL,
  "embarques" INTEGER NOT NULL DEFAULT 0,
  "preavisos" INTEGER NOT NULL DEFAULT 0,
  "boletines" INTEGER NOT NULL DEFAULT 0,
  "resumen" TEXT,
  "hallazgos" JSONB NOT NULL DEFAULT '[]',
  "costoUsd" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "error" TEXT,
  CONSTRAINT "agente_ejecuciones_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "agente_ejecuciones_iniciadoAt_idx" ON "agente_ejecuciones"("iniciadoAt");
