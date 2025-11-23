-- CreateEnum
CREATE TYPE "PosDraftStatus" AS ENUM ('PENDING', 'CONVERTED', 'CANCELLED');

-- CreateTable
CREATE TABLE pos."PosDraft" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "customerId" TEXT,
    "createdById" TEXT,
    "saleId" TEXT,
    "status" "PosDraftStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PosDraft_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PosDraft_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "PosDraft_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "PosDraft_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES pos."PosSale"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE pos."PosDraftItem" (
    "id" TEXT NOT NULL,
    "draftId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unitPrice" DECIMAL(12,2) NOT NULL,
    "discountAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,

    CONSTRAINT "PosDraftItem_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PosDraftItem_draftId_fkey" FOREIGN KEY ("draftId") REFERENCES pos."PosDraft"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "PosDraftItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "PosDraft_code_key" ON pos."PosDraft"("code");

-- CreateIndex
CREATE INDEX "PosDraft_saleId_idx" ON pos."PosDraft"("saleId");

-- CreateIndex
CREATE INDEX "PosDraft_customerId_idx" ON pos."PosDraft"("customerId");

-- CreateIndex
CREATE INDEX "PosDraft_createdById_idx" ON pos."PosDraft"("createdById");

-- CreateIndex
CREATE INDEX "PosDraftItem_draftId_idx" ON pos."PosDraftItem"("draftId");

-- CreateIndex
CREATE INDEX "PosDraftItem_productId_idx" ON pos."PosDraftItem"("productId");

