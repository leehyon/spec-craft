-- Migration: change refId from global unique to composite (projectId, refId)
-- Each project can now have its own CRS-0001 / SRS-0001 / etc. sequence.

-- CrsItem
CREATE UNIQUE INDEX "CrsItem_projectId_refId_key" ON "CrsItem"("projectId", "refId");
DROP INDEX "CrsItem_refId_key";

-- SrsItem
CREATE UNIQUE INDEX "SrsItem_projectId_refId_key" ON "SrsItem"("projectId", "refId");
DROP INDEX "SrsItem_refId_key";

-- SwrsItem
CREATE UNIQUE INDEX "SwrsItem_projectId_refId_key" ON "SwrsItem"("projectId", "refId");
DROP INDEX "SwrsItem_refId_key";

-- TestCase
CREATE UNIQUE INDEX "TestCase_projectId_refId_key" ON "TestCase"("projectId", "refId");
DROP INDEX "TestCase_refId_key";

-- OpenIssue
CREATE UNIQUE INDEX "OpenIssue_projectId_refId_key" ON "OpenIssue"("projectId", "refId");
DROP INDEX "OpenIssue_refId_key";
