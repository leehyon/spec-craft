-- CreateTable
CREATE TABLE "ProjectViewer" (
    "projectId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "addedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY ("projectId", "userId"),
    CONSTRAINT "ProjectViewer_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ProjectViewer_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "CrsItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projectId" TEXT NOT NULL,
    "refId" TEXT NOT NULL,
    "statement" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "sourceRef" TEXT,
    "rationale" TEXT,
    "priority" TEXT NOT NULL DEFAULT 'must',
    "status" TEXT NOT NULL DEFAULT 'Draft',
    "issue" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "CrsItem_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "SrsItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projectId" TEXT NOT NULL,
    "refId" TEXT NOT NULL,
    "statement" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "parentCrsId" TEXT,
    "derived" TEXT NOT NULL DEFAULT 'No',
    "rationale" TEXT NOT NULL,
    "verificationMethod" TEXT NOT NULL DEFAULT 'Unknown',
    "status" TEXT NOT NULL DEFAULT 'Draft',
    "issue" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "SrsItem_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "SrsItem_parentCrsId_fkey" FOREIGN KEY ("parentCrsId") REFERENCES "CrsItem" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "SwrsItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projectId" TEXT NOT NULL,
    "refId" TEXT NOT NULL,
    "statement" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "parentSrsId" TEXT,
    "softwareBoundary" TEXT NOT NULL DEFAULT 'Unknown',
    "derived" TEXT NOT NULL DEFAULT 'No',
    "rationale" TEXT NOT NULL,
    "verificationMethod" TEXT NOT NULL DEFAULT 'Unknown',
    "status" TEXT NOT NULL DEFAULT 'Draft',
    "issue" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "SwrsItem_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "SwrsItem_parentSrsId_fkey" FOREIGN KEY ("parentSrsId") REFERENCES "SrsItem" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "TestCase" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projectId" TEXT NOT NULL,
    "refId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "parentSwrsId" TEXT,
    "testType" TEXT NOT NULL DEFAULT 'Unit',
    "precondition" TEXT,
    "steps" TEXT NOT NULL,
    "expectedResult" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Draft',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "TestCase_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "TestCase_parentSwrsId_fkey" FOREIGN KEY ("parentSwrsId") REFERENCES "SwrsItem" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "OpenIssue" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projectId" TEXT NOT NULL,
    "refId" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "linkedRef" TEXT,
    "description" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Open',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "OpenIssue_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "AiRun" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projectId" TEXT NOT NULL,
    "runType" TEXT NOT NULL,
    "inputSnapshot" TEXT NOT NULL,
    "promptSummary" TEXT NOT NULL,
    "outputSummary" TEXT,
    "modelName" TEXT NOT NULL,
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" DATETIME,
    "status" TEXT NOT NULL DEFAULT 'running',
    "errorMessage" TEXT,
    CONSTRAINT "AiRun_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Project" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "requirementDoc" TEXT,
    "userStories" TEXT,
    "entities" TEXT,
    "dbDesign" TEXT,
    "visibility" TEXT NOT NULL DEFAULT 'private',
    "forkedFromId" TEXT,
    "userId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Project_forkedFromId_fkey" FOREIGN KEY ("forkedFromId") REFERENCES "Project" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Project_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Project" ("createdAt", "dbDesign", "description", "entities", "id", "name", "requirementDoc", "updatedAt", "userId", "userStories") SELECT "createdAt", "dbDesign", "description", "entities", "id", "name", "requirementDoc", "updatedAt", "userId", "userStories" FROM "Project";
DROP TABLE "Project";
ALTER TABLE "new_Project" RENAME TO "Project";
CREATE INDEX "Project_userId_idx" ON "Project"("userId");
CREATE INDEX "Project_visibility_idx" ON "Project"("visibility");
CREATE INDEX "Project_forkedFromId_idx" ON "Project"("forkedFromId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "CrsItem_refId_key" ON "CrsItem"("refId");

-- CreateIndex
CREATE INDEX "CrsItem_projectId_idx" ON "CrsItem"("projectId");

-- CreateIndex
CREATE INDEX "CrsItem_status_idx" ON "CrsItem"("status");

-- CreateIndex
CREATE UNIQUE INDEX "SrsItem_refId_key" ON "SrsItem"("refId");

-- CreateIndex
CREATE INDEX "SrsItem_projectId_idx" ON "SrsItem"("projectId");

-- CreateIndex
CREATE INDEX "SrsItem_status_idx" ON "SrsItem"("status");

-- CreateIndex
CREATE INDEX "SrsItem_parentCrsId_idx" ON "SrsItem"("parentCrsId");

-- CreateIndex
CREATE UNIQUE INDEX "SwrsItem_refId_key" ON "SwrsItem"("refId");

-- CreateIndex
CREATE INDEX "SwrsItem_projectId_idx" ON "SwrsItem"("projectId");

-- CreateIndex
CREATE INDEX "SwrsItem_status_idx" ON "SwrsItem"("status");

-- CreateIndex
CREATE INDEX "SwrsItem_parentSrsId_idx" ON "SwrsItem"("parentSrsId");

-- CreateIndex
CREATE UNIQUE INDEX "TestCase_refId_key" ON "TestCase"("refId");

-- CreateIndex
CREATE INDEX "TestCase_projectId_idx" ON "TestCase"("projectId");

-- CreateIndex
CREATE INDEX "TestCase_parentSwrsId_idx" ON "TestCase"("parentSwrsId");

-- CreateIndex
CREATE UNIQUE INDEX "OpenIssue_refId_key" ON "OpenIssue"("refId");

-- CreateIndex
CREATE INDEX "OpenIssue_projectId_idx" ON "OpenIssue"("projectId");

-- CreateIndex
CREATE INDEX "OpenIssue_status_idx" ON "OpenIssue"("status");

-- CreateIndex
CREATE INDEX "AiRun_projectId_runType_idx" ON "AiRun"("projectId", "runType");

-- CreateIndex
CREATE INDEX "AiRun_status_idx" ON "AiRun"("status");
