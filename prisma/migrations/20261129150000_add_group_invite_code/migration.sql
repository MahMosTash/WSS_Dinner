-- AlterTable
ALTER TABLE "DinnerGroup" ADD COLUMN "inviteCode" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "DinnerGroup_inviteCode_key" ON "DinnerGroup"("inviteCode");
