-- Add refunds breakdown column to POS sessions
ALTER TABLE "pos"."PosSession"
  ADD COLUMN IF NOT EXISTS "refundsBreakdown" JSONB;

-- Ensure fresh state if previous attempts partially succeeded
DROP TABLE IF EXISTS "pos"."PosReturnItem" CASCADE;
DROP TABLE IF EXISTS "pos"."PosReturn" CASCADE;

-- Create table for POS returns
CREATE TABLE "pos"."PosReturn" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "sessionId" TEXT NOT NULL,
  "saleId" TEXT NOT NULL,
  "cashierId" TEXT NOT NULL,
  "refundMethod" "public"."PaymentMethod" NOT NULL,
  "refundAmount" NUMERIC(14, 2) NOT NULL,
  "netAmount" NUMERIC(14, 2) NOT NULL,
  "taxAmount" NUMERIC(14, 2) NOT NULL,
  "note" TEXT,
  "reference" TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PosReturn_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PosReturn_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "pos"."PosSession"("id") ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT "PosReturn_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "pos"."PosSale"("id") ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT "PosReturn_cashierId_fkey" FOREIGN KEY ("cashierId") REFERENCES "public"."User"("id") ON UPDATE CASCADE ON DELETE RESTRICT
);

CREATE INDEX "PosReturn_sessionId_idx" ON "pos"."PosReturn" ("sessionId");
CREATE INDEX "PosReturn_saleId_idx" ON "pos"."PosReturn" ("saleId");
CREATE INDEX "PosReturn_cashierId_idx" ON "pos"."PosReturn" ("cashierId");

-- Create table for POS return items
CREATE TABLE "pos"."PosReturnItem" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "returnId" TEXT NOT NULL,
  "saleItemId" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL,
  "unitNet" NUMERIC(12, 4) NOT NULL,
  "lineNet" NUMERIC(14, 2) NOT NULL,
  "lineTax" NUMERIC(14, 2) NOT NULL,
  "lineTotal" NUMERIC(14, 2) NOT NULL,
  CONSTRAINT "PosReturnItem_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PosReturnItem_returnId_fkey" FOREIGN KEY ("returnId") REFERENCES "pos"."PosReturn"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT "PosReturnItem_saleItemId_fkey" FOREIGN KEY ("saleItemId") REFERENCES "pos"."PosSaleItem"("id") ON UPDATE CASCADE ON DELETE RESTRICT
);

CREATE INDEX "PosReturnItem_returnId_idx" ON "pos"."PosReturnItem" ("returnId");
CREATE INDEX "PosReturnItem_saleItemId_idx" ON "pos"."PosReturnItem" ("saleItemId");
