-- CreateEnum
CREATE TYPE "public"."SecurityAlertSeverity" AS ENUM ('LOW', 'MEDIUM', 'HIGH');

-- AlterTable
ALTER TABLE "pos"."PosSession" RENAME COLUMN "note" TO "openingNote";

ALTER TABLE "pos"."PosSession"
ADD COLUMN     "cashTolerance" DECIMAL(12,2),
ADD COLUMN     "closingNote" TEXT,
ADD COLUMN     "manualCashIn" DECIMAL(12,2),
ADD COLUMN     "manualCashOut" DECIMAL(12,2);

-- CreateTable
CREATE TABLE "public"."SecurityAlert" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "email" TEXT,
    "action" TEXT NOT NULL,
    "recentAttempts" INTEGER NOT NULL,
    "windowMinutes" INTEGER NOT NULL,
    "severity" "public"."SecurityAlertSeverity" NOT NULL DEFAULT 'MEDIUM',
    "message" TEXT,
    "metadata" JSONB,
    "acknowledgedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SecurityAlert_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SecurityAlert_userId_idx" ON "public"."SecurityAlert"("userId");

-- CreateIndex
CREATE INDEX "SecurityAlert_createdAt_idx" ON "public"."SecurityAlert"("createdAt");

-- AddForeignKey
ALTER TABLE "public"."SecurityAlert" ADD CONSTRAINT "SecurityAlert_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
