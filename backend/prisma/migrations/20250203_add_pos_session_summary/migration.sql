ALTER TABLE "pos"."PosSession" ADD COLUMN "closedById" TEXT;
ALTER TABLE "pos"."PosSession" ADD COLUMN "closingCashMovements" JSONB;
ALTER TABLE "pos"."PosSession" ADD COLUMN "paymentsBreakdown" JSONB;
ALTER TABLE "pos"."PosSession" ADD COLUMN "netSales" DECIMAL(14,2);
ALTER TABLE "pos"."PosSession" ADD COLUMN "taxTotal" DECIMAL(14,2);
ALTER TABLE "pos"."PosSession" ADD COLUMN "refundTotal" DECIMAL(14,2);
ALTER TABLE "pos"."PosSession" ADD COLUMN "forceClosedReason" TEXT;

ALTER TABLE "pos"."PosSession"
  ADD CONSTRAINT "PosSession_closedById_fkey"
  FOREIGN KEY ("closedById") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "PosSession_openedAt_idx" ON "pos"."PosSession" ("openedAt");


