-- AlterTable
ALTER TABLE "Project" ADD COLUMN "lockedElements" JSONB NOT NULL DEFAULT '[]';
