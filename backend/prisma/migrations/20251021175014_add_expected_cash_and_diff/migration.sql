-- AlterTable
ALTER TABLE "pos"."PosSession" ADD COLUMN     "cashDiff" DECIMAL(14,2),
ADD COLUMN     "expectedCash" DECIMAL(14,2);
