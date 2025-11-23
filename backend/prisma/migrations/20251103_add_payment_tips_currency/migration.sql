-- Add tips and currency metadata to payments
ALTER TABLE "pos"."PosPayment"
  ADD COLUMN "tipAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN "currencyCode" VARCHAR(3),
  ADD COLUMN "exchangeRate" DECIMAL(18,6);

-- Add tips summary fields to sessions
ALTER TABLE "pos"."PosSession"
  ADD COLUMN "totalTips" DECIMAL(14,2),
  ADD COLUMN "tipsBreakdown" JSONB;
