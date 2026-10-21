-- CreateEnum
CREATE TYPE "ClientContainerStatus" AS ENUM ('BOOKED', 'LOADED', 'IN_TRANSIT', 'ARRIVED', 'CUSTOMS', 'RELEASED', 'DELIVERED');

-- AlterTable
ALTER TABLE "lcl_shipments" ADD COLUMN     "agentName" TEXT,
ADD COLUMN     "agentReference" TEXT,
ADD COLUMN     "arrivedAt" TIMESTAMP(3),
ADD COLUMN     "consigneeName" TEXT,
ADD COLUMN     "containerNumber" TEXT,
ADD COLUMN     "containerType" TEXT,
ADD COLUMN     "description" TEXT,
ADD COLUMN     "hsCode" TEXT,
ADD COLUMN     "lclBookingId" TEXT,
ADD COLUMN     "marks" TEXT,
ADD COLUMN     "mblNumber" TEXT,
ADD COLUMN     "packageType" TEXT,
ADD COLUMN     "pieces" INTEGER,
ADD COLUMN     "placeOfDelivery" TEXT,
ADD COLUMN     "portOfDischarge" TEXT,
ADD COLUMN     "portOfLoading" TEXT,
ADD COLUMN     "sealNumber" TEXT,
ADD COLUMN     "shipperName" TEXT,
ADD COLUMN     "shippingLine" TEXT,
ADD COLUMN     "source" TEXT NOT NULL DEFAULT 'AGENTE',
ADD COLUMN     "status" "ClientContainerStatus" NOT NULL DEFAULT 'IN_TRANSIT',
ADD COLUMN     "totalWeight" DOUBLE PRECISION,
ADD COLUMN     "vessel" TEXT,
ADD COLUMN     "voyage" TEXT;

-- AlterTable
ALTER TABLE "container_shipments" ADD COLUMN     "arrivedAt" TIMESTAMP(3),
ADD COLUMN     "blData" JSONB,
ADD COLUMN     "bookingNumber" TEXT,
ADD COLUMN     "containerNumber" TEXT,
ADD COLUMN     "containerType" TEXT,
ADD COLUMN     "portOfDischarge" TEXT,
ADD COLUMN     "portOfLoading" TEXT,
ADD COLUMN     "sealNumber" TEXT,
ADD COLUMN     "shippingLine" TEXT,
ADD COLUMN     "status" "ClientContainerStatus" NOT NULL DEFAULT 'IN_TRANSIT',
ADD COLUMN     "totalWeight" DOUBLE PRECISION,
ADD COLUMN     "vessel" TEXT,
ADD COLUMN     "voyage" TEXT;

-- CreateTable
CREATE TABLE "tracked_containers" (
    "id" TEXT NOT NULL,
    "method" TEXT NOT NULL DEFAULT 'FCL',
    "clientCargo" TEXT NOT NULL,
    "bl" TEXT,
    "carrier" TEXT,
    "containerNumber" TEXT,
    "vessel" TEXT,
    "voyage" TEXT,
    "pol" TEXT,
    "pod" TEXT,
    "casillero" TEXT,
    "cbm" DOUBLE PRECISION,
    "etd" TIMESTAMP(3),
    "eta" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'PENDIENTE',
    "notes" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tracked_containers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "container_shipment_events" (
    "id" TEXT NOT NULL,
    "containerShipmentId" TEXT NOT NULL,
    "status" "ClientContainerStatus",
    "title" TEXT NOT NULL,
    "location" TEXT,
    "note" TEXT,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "visibleToClient" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "container_shipment_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "container_documents" (
    "id" TEXT NOT NULL,
    "containerShipmentId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "visibleToClient" BOOLEAN NOT NULL DEFAULT true,
    "uploadedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "container_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lcl_shipment_events" (
    "id" TEXT NOT NULL,
    "lclShipmentId" TEXT NOT NULL,
    "status" "ClientContainerStatus",
    "title" TEXT NOT NULL,
    "location" TEXT,
    "note" TEXT,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "visibleToClient" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lcl_shipment_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lcl_shipment_documents" (
    "id" TEXT NOT NULL,
    "lclShipmentId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "visibleToClient" BOOLEAN NOT NULL DEFAULT true,
    "uploadedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lcl_shipment_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lcl_arrival_notices" (
    "id" TEXT NOT NULL,
    "lclShipmentId" TEXT NOT NULL,
    "recipients" TEXT[],
    "cc" TEXT[],
    "subject" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "attachments" TEXT[],
    "sentById" TEXT,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lcl_arrival_notices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cargo_photos" (
    "id" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "thumbKey" TEXT,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "caption" TEXT,
    "fclShipmentId" TEXT,
    "cargoManagementId" TEXT,
    "containerShipmentId" TEXT,
    "uploadedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cargo_photos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "tracked_containers_carrier_idx" ON "tracked_containers"("carrier");

-- CreateIndex
CREATE INDEX "tracked_containers_eta_idx" ON "tracked_containers"("eta");

-- CreateIndex
CREATE INDEX "tracked_containers_status_idx" ON "tracked_containers"("status");

-- CreateIndex
CREATE INDEX "tracked_containers_method_idx" ON "tracked_containers"("method");

-- CreateIndex
CREATE INDEX "container_shipment_events_containerShipmentId_occurredAt_idx" ON "container_shipment_events"("containerShipmentId", "occurredAt");

-- CreateIndex
CREATE UNIQUE INDEX "container_documents_storageKey_key" ON "container_documents"("storageKey");

-- CreateIndex
CREATE INDEX "container_documents_containerShipmentId_idx" ON "container_documents"("containerShipmentId");

-- CreateIndex
CREATE INDEX "lcl_shipment_events_lclShipmentId_occurredAt_idx" ON "lcl_shipment_events"("lclShipmentId", "occurredAt");

-- CreateIndex
CREATE UNIQUE INDEX "lcl_shipment_documents_storageKey_key" ON "lcl_shipment_documents"("storageKey");

-- CreateIndex
CREATE INDEX "lcl_shipment_documents_lclShipmentId_idx" ON "lcl_shipment_documents"("lclShipmentId");

-- CreateIndex
CREATE INDEX "lcl_arrival_notices_lclShipmentId_sentAt_idx" ON "lcl_arrival_notices"("lclShipmentId", "sentAt");

-- CreateIndex
CREATE UNIQUE INDEX "cargo_photos_storageKey_key" ON "cargo_photos"("storageKey");

-- CreateIndex
CREATE INDEX "cargo_photos_fclShipmentId_idx" ON "cargo_photos"("fclShipmentId");

-- CreateIndex
CREATE INDEX "cargo_photos_cargoManagementId_idx" ON "cargo_photos"("cargoManagementId");

-- CreateIndex
CREATE INDEX "cargo_photos_containerShipmentId_idx" ON "cargo_photos"("containerShipmentId");

-- CreateIndex
CREATE UNIQUE INDEX "lcl_shipments_lclBookingId_key" ON "lcl_shipments"("lclBookingId");

-- CreateIndex
CREATE INDEX "lcl_shipments_status_idx" ON "lcl_shipments"("status");

-- CreateIndex
CREATE INDEX "container_shipments_status_idx" ON "container_shipments"("status");

-- AddForeignKey
ALTER TABLE "tracked_containers" ADD CONSTRAINT "tracked_containers_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "container_shipment_events" ADD CONSTRAINT "container_shipment_events_containerShipmentId_fkey" FOREIGN KEY ("containerShipmentId") REFERENCES "container_shipments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "container_shipment_events" ADD CONSTRAINT "container_shipment_events_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "container_documents" ADD CONSTRAINT "container_documents_containerShipmentId_fkey" FOREIGN KEY ("containerShipmentId") REFERENCES "container_shipments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "container_documents" ADD CONSTRAINT "container_documents_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lcl_shipment_events" ADD CONSTRAINT "lcl_shipment_events_lclShipmentId_fkey" FOREIGN KEY ("lclShipmentId") REFERENCES "lcl_shipments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lcl_shipment_events" ADD CONSTRAINT "lcl_shipment_events_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lcl_shipment_documents" ADD CONSTRAINT "lcl_shipment_documents_lclShipmentId_fkey" FOREIGN KEY ("lclShipmentId") REFERENCES "lcl_shipments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lcl_shipment_documents" ADD CONSTRAINT "lcl_shipment_documents_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lcl_arrival_notices" ADD CONSTRAINT "lcl_arrival_notices_lclShipmentId_fkey" FOREIGN KEY ("lclShipmentId") REFERENCES "lcl_shipments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lcl_arrival_notices" ADD CONSTRAINT "lcl_arrival_notices_sentById_fkey" FOREIGN KEY ("sentById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cargo_photos" ADD CONSTRAINT "cargo_photos_fclShipmentId_fkey" FOREIGN KEY ("fclShipmentId") REFERENCES "fcl_shipments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cargo_photos" ADD CONSTRAINT "cargo_photos_cargoManagementId_fkey" FOREIGN KEY ("cargoManagementId") REFERENCES "cargo_management"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cargo_photos" ADD CONSTRAINT "cargo_photos_containerShipmentId_fkey" FOREIGN KEY ("containerShipmentId") REFERENCES "container_shipments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cargo_photos" ADD CONSTRAINT "cargo_photos_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Datos: los contenedores / LCL que ya pasaron su ETA quedan como arribados
-- (el estado nuevo arranca en IN_TRANSIT para todos).
UPDATE "container_shipments" SET "status" = 'ARRIVED', "arrivedAt" = "eta" WHERE "eta" < NOW();
UPDATE "lcl_shipments" SET "status" = 'ARRIVED', "arrivedAt" = "eta" WHERE "eta" < NOW();
