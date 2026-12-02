-- Migration: domain → category (4 tables) + priority default 'must' → 'UNSPECIFIED'
-- + AiRun.validationWarn (soft warnings JSON)
--
-- SQLite supports ALTER TABLE RENAME COLUMN since 3.25 (we are on 3.45).
-- For DEFAULT change, SQLite does NOT support ALTER COLUMN; we rebuild the table.

-- 1. Rename domain → category in 3 tables (no data loss)
ALTER TABLE "CrsItem" RENAME COLUMN "domain" TO "category";
ALTER TABLE "SrsItem" RENAME COLUMN "domain" TO "category";
ALTER TABLE "SwrsItem" RENAME COLUMN "domain" TO "category";

-- 2. Change CrsItem.priority default 'must' → 'UNSPECIFIED'
-- SQLite can't ALTER DEFAULT; rebuild CrsItem.
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_CrsItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projectId" TEXT NOT NULL,
    "refId" TEXT NOT NULL,
    "statement" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "sourceRef" TEXT,
    "rationale" TEXT,
    "priority" TEXT NOT NULL DEFAULT 'UNSPECIFIED',
    "status" TEXT NOT NULL DEFAULT 'Draft',
    "issue" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "CrsItem_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_CrsItem" ("id", "projectId", "refId", "statement", "category", "sourceRef", "rationale", "priority", "status", "issue", "createdAt", "updatedAt")
  SELECT "id", "projectId", "refId", "statement", "category", "sourceRef", "rationale", "priority", "status", "issue", "createdAt", "updatedAt" FROM "CrsItem";
DROP TABLE "CrsItem";
ALTER TABLE "new_CrsItem" RENAME TO "CrsItem";

-- 3. AiRun: add validationWarn column (nullable, no default needed)
ALTER TABLE "AiRun" ADD COLUMN "validationWarn" TEXT;

-- 4. Recreate indexes that were dropped during table rebuild
CREATE UNIQUE INDEX "CrsItem_projectId_refId_key" ON "CrsItem"("projectId", "refId");
CREATE INDEX "CrsItem_projectId_idx" ON "CrsItem"("projectId");
CREATE INDEX "CrsItem_status_idx" ON "CrsItem"("status");

PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;