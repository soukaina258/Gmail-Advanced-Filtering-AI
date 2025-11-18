-- CreateEnum
CREATE TYPE "AutoResponseRuleType" AS ENUM ('KEYWORD_BASED', 'SUBJECT_FILTER', 'SENDER_FILTER', 'TIME_BASED', 'PRIORITY_BASED', 'CUSTOM');

-- CreateEnum
CREATE TYPE "AutoResponseFieldType" AS ENUM ('SUBJECT', 'BODY', 'SENDER', 'SENDER_DOMAIN', 'RECIPIENT', 'TIME_OF_DAY', 'DAY_OF_WEEK', 'CATEGORY', 'PRIORITY', 'ATTACHMENT_COUNT', 'EMAIL_LENGTH');

-- CreateEnum
CREATE TYPE "AutoResponseOperator" AS ENUM ('CONTAINS', 'NOT_CONTAINS', 'EQUALS', 'NOT_EQUALS', 'STARTS_WITH', 'ENDS_WITH', 'REGEX_MATCH', 'GREATER_THAN', 'LESS_THAN', 'IN_LIST', 'NOT_IN_LIST');

-- CreateEnum
CREATE TYPE "AutoResponseTone" AS ENUM ('FORMAL', 'PROFESSIONAL', 'CASUAL', 'FRIENDLY', 'EMPATHETIC', 'NEUTRAL');

-- CreateEnum
CREATE TYPE "AutoResponseActionType" AS ENUM ('SEND_TEMPLATE', 'FORWARD_EMAIL', 'MARK_AS_READ', 'MARK_AS_RESOLVED', 'ADD_TO_CRM', 'ASSIGN_TO_AGENT', 'ADD_TAG', 'SET_PRIORITY', 'SCHEDULE_FOLLOWUP');

-- CreateEnum
CREATE TYPE "FallbackBehavior" AS ENUM ('DEFAULT_MESSAGE', 'FORWARD_TO_HUMAN', 'AI_GENERATE', 'NO_RESPONSE');

-- CreateEnum
CREATE TYPE "AutoResponseStatus" AS ENUM ('TRIGGERED', 'SENT', 'FAILED', 'SKIPPED', 'PENDING', 'CANCELLED');

-- CreateTable
CREATE TABLE "Email" (
    "id" TEXT NOT NULL,
    "gmailMessageId" TEXT,
    "threadId" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "sender" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "preview" TEXT NOT NULL,
    "read" BOOLEAN NOT NULL DEFAULT false,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "trash" BOOLEAN NOT NULL DEFAULT false,
    "body" TEXT NOT NULL,
    "priority" TEXT NOT NULL DEFAULT 'normal',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "handledAt" TIMESTAMP(3),
    "isHandled" BOOLEAN NOT NULL DEFAULT false,
    "reason" TEXT,
    "status" TEXT,
    "notes" JSONB[],
    "userEmail" TEXT NOT NULL,
    "categoryId" TEXT,
    "to" TEXT,
    "transferred" BOOLEAN NOT NULL DEFAULT false,
    "transferredAt" TIMESTAMP(3),
    "emailAddressId" TEXT,
    "headers" TEXT,
    "parentId" TEXT,
    "originalRecipient" TEXT,
    "deliveredToParent" TEXT,

    CONSTRAINT "Email_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Category" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "icon" TEXT,
    "color" TEXT NOT NULL,
    "bgColor" TEXT NOT NULL,
    "borderColor" TEXT NOT NULL,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "protected" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "userEmail" TEXT NOT NULL,
    "tags" TEXT[],
    "enableAutoResponse" BOOLEAN NOT NULL DEFAULT false,
    "enableDraftSuggestion" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Category_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "historyId" TEXT,
    "accessToken" TEXT,
    "refreshToken" TEXT,
    "tokenExpiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "signature" TEXT,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Admin" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Admin_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailAddress" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "parentId" TEXT,

    CONSTRAINT "EmailAddress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgentEmailAccess" (
    "id" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "emailAddressId" TEXT NOT NULL,
    "canRead" BOOLEAN NOT NULL DEFAULT true,
    "canWrite" BOOLEAN NOT NULL DEFAULT true,
    "canManage" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AgentEmailAccess_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Agent" (
    "id" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "email" TEXT,
    "name" TEXT NOT NULL,
    "initials" TEXT,
    "password" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "mustChangePassword" BOOLEAN NOT NULL DEFAULT true,
    "lastLoginAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "canCreateTemplates" BOOLEAN NOT NULL DEFAULT false,
    "canAddCategories" BOOLEAN NOT NULL DEFAULT false,
    "canAddSignature" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Agent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Team" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "color" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Team_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeamMember" (
    "id" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'member',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TeamMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeamEmailAccess" (
    "id" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "emailAddressId" TEXT NOT NULL,
    "canRead" BOOLEAN NOT NULL DEFAULT true,
    "canWrite" BOOLEAN NOT NULL DEFAULT true,
    "canManage" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TeamEmailAccess_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailAction" (
    "id" TEXT NOT NULL,
    "emailId" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "details" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmailAction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgentStatistics" (
    "id" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "emailAddressId" TEXT,
    "date" DATE NOT NULL,
    "emailsHandled" INTEGER NOT NULL DEFAULT 0,
    "emailsReplied" INTEGER NOT NULL DEFAULT 0,
    "emailsCategorized" INTEGER NOT NULL DEFAULT 0,
    "emailsTransferred" INTEGER NOT NULL DEFAULT 0,
    "averageResponseTime" DOUBLE PRECISION,
    "totalWorkingTime" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AgentStatistics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailReply" (
    "id" TEXT NOT NULL,
    "emailId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "attachments" JSONB,
    "cc" TEXT,

    CONSTRAINT "EmailReply_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Attachment" (
    "id" TEXT NOT NULL,
    "emailId" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "driveId" TEXT,
    "attachmentId" TEXT NOT NULL,
    "data" BYTEA,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Attachment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProcessingJob" (
    "id" TEXT NOT NULL,
    "emailId" TEXT NOT NULL,
    "userEmail" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "sender" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "priority" INTEGER NOT NULL DEFAULT 1,
    "status" TEXT NOT NULL DEFAULT 'queued',
    "type" TEXT NOT NULL DEFAULT 'normal',
    "targetCategory" TEXT,
    "targetTags" TEXT[],
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "maxAttempts" INTEGER NOT NULL DEFAULT 3,
    "lastError" TEXT,
    "processingStartedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProcessingJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailPresence" (
    "id" TEXT NOT NULL,
    "emailId" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "agentName" TEXT NOT NULL,
    "initials" TEXT NOT NULL,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeen" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmailPresence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProcessingSession" (
    "id" TEXT NOT NULL,
    "userEmail" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "categoryName" TEXT NOT NULL,
    "categoryTags" TEXT[],
    "status" TEXT NOT NULL DEFAULT 'active',
    "currentOffset" INTEGER NOT NULL DEFAULT 0,
    "batchSize" INTEGER NOT NULL DEFAULT 15,
    "totalProcessed" INTEGER NOT NULL DEFAULT 0,
    "totalFound" INTEGER,
    "lastBatchSize" INTEGER NOT NULL DEFAULT 0,
    "errorCount" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "resumeAfter" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "ProcessingSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReplyTemplate" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "category" TEXT,
    "contextGuidelines" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "priority" INTEGER NOT NULL DEFAULT 0,
    "tags" TEXT[],
    "adminId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReplyTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AutoResponseRule" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "ruleType" "AutoResponseRuleType" NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "priority" INTEGER NOT NULL DEFAULT 0,
    "adminId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "templateId" TEXT,

    CONSTRAINT "AutoResponseRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AutoResponseCondition" (
    "id" TEXT NOT NULL,
    "ruleId" TEXT NOT NULL,
    "fieldType" "AutoResponseFieldType" NOT NULL,
    "operator" "AutoResponseOperator" NOT NULL,
    "value" TEXT NOT NULL,
    "isNegated" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AutoResponseCondition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AutoResponseTemplate" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "tone" "AutoResponseTone" NOT NULL DEFAULT 'PROFESSIONAL',
    "language" TEXT NOT NULL DEFAULT 'en',
    "category" TEXT,
    "placeholders" TEXT[],
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "priority" INTEGER NOT NULL DEFAULT 0,
    "adminId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AutoResponseTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AutoResponseAction" (
    "id" TEXT NOT NULL,
    "ruleId" TEXT NOT NULL,
    "actionType" "AutoResponseActionType" NOT NULL,
    "parameters" JSONB,
    "order" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AutoResponseAction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AutoResponseConfig" (
    "id" TEXT NOT NULL,
    "adminId" TEXT NOT NULL,
    "aiConfidenceThreshold" DOUBLE PRECISION NOT NULL DEFAULT 0.8,
    "aiTonePreference" "AutoResponseTone" NOT NULL DEFAULT 'PROFESSIONAL',
    "aiMaxWordCount" INTEGER NOT NULL DEFAULT 200,
    "aiLanguageDetection" BOOLEAN NOT NULL DEFAULT true,
    "fallbackBehavior" "FallbackBehavior" NOT NULL DEFAULT 'DEFAULT_MESSAGE',
    "fallbackTemplateId" TEXT,
    "fallbackForwardTo" TEXT,
    "enableAutoResponse" BOOLEAN NOT NULL DEFAULT false,
    "enableAISuggestions" BOOLEAN NOT NULL DEFAULT true,
    "processingDelay" INTEGER NOT NULL DEFAULT 0,
    "businessHoursOnly" BOOLEAN NOT NULL DEFAULT false,
    "businessStartHour" INTEGER NOT NULL DEFAULT 9,
    "businessEndHour" INTEGER NOT NULL DEFAULT 17,
    "businessDays" TEXT[] DEFAULT ARRAY['monday', 'tuesday', 'wednesday', 'thursday', 'friday']::TEXT[],
    "timeZone" TEXT NOT NULL DEFAULT 'UTC',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AutoResponseConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AutoResponseLog" (
    "id" TEXT NOT NULL,
    "emailId" TEXT NOT NULL,
    "ruleId" TEXT,
    "templateId" TEXT,
    "status" "AutoResponseStatus" NOT NULL,
    "triggerReason" TEXT,
    "aiConfidence" DOUBLE PRECISION,
    "responseContent" TEXT,
    "errorMessage" TEXT,
    "processingTime" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AutoResponseLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AIRequest" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'queued',
    "result" JSONB,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "processedAt" TIMESTAMP(3),

    CONSTRAINT "AIRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DraftSuggestion" (
    "id" TEXT NOT NULL,
    "emailId" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "categoryName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DraftSuggestion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Email_gmailMessageId_key" ON "Email"("gmailMessageId");

-- CreateIndex
CREATE INDEX "Email_threadId_idx" ON "Email"("threadId");

-- CreateIndex
CREATE INDEX "Email_categoryId_idx" ON "Email"("categoryId");

-- CreateIndex
CREATE INDEX "Email_priority_idx" ON "Email"("priority");

-- CreateIndex
CREATE INDEX "Email_userEmail_trash_date_idx" ON "Email"("userEmail", "trash", "date");

-- CreateIndex
CREATE INDEX "Email_userEmail_sender_trash_idx" ON "Email"("userEmail", "sender", "trash");

-- CreateIndex
CREATE INDEX "Email_userEmail_trash_status_idx" ON "Email"("userEmail", "trash", "status");

-- CreateIndex
CREATE INDEX "Email_date_idx" ON "Email"("date");

-- CreateIndex
CREATE INDEX "Email_emailAddressId_idx" ON "Email"("emailAddressId");

-- CreateIndex
CREATE INDEX "Email_parentId_idx" ON "Email"("parentId");

-- CreateIndex
CREATE INDEX "Category_userEmail_idx" ON "Category"("userEmail");

-- CreateIndex
CREATE UNIQUE INDEX "Category_name_userEmail_key" ON "Category"("name", "userEmail");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Admin_email_key" ON "Admin"("email");

-- CreateIndex
CREATE UNIQUE INDEX "EmailAddress_email_key" ON "EmailAddress"("email");

-- CreateIndex
CREATE INDEX "EmailAddress_email_idx" ON "EmailAddress"("email");

-- CreateIndex
CREATE INDEX "EmailAddress_isActive_idx" ON "EmailAddress"("isActive");

-- CreateIndex
CREATE INDEX "EmailAddress_parentId_idx" ON "EmailAddress"("parentId");

-- CreateIndex
CREATE INDEX "AgentEmailAccess_agentId_idx" ON "AgentEmailAccess"("agentId");

-- CreateIndex
CREATE INDEX "AgentEmailAccess_emailAddressId_idx" ON "AgentEmailAccess"("emailAddressId");

-- CreateIndex
CREATE UNIQUE INDEX "AgentEmailAccess_agentId_emailAddressId_key" ON "AgentEmailAccess"("agentId", "emailAddressId");

-- CreateIndex
CREATE UNIQUE INDEX "Agent_username_key" ON "Agent"("username");

-- CreateIndex
CREATE INDEX "Agent_username_idx" ON "Agent"("username");

-- CreateIndex
CREATE INDEX "Agent_isActive_idx" ON "Agent"("isActive");

-- CreateIndex
CREATE UNIQUE INDEX "Team_name_key" ON "Team"("name");

-- CreateIndex
CREATE INDEX "Team_name_idx" ON "Team"("name");

-- CreateIndex
CREATE INDEX "Team_isActive_idx" ON "Team"("isActive");

-- CreateIndex
CREATE INDEX "TeamMember_teamId_idx" ON "TeamMember"("teamId");

-- CreateIndex
CREATE INDEX "TeamMember_agentId_idx" ON "TeamMember"("agentId");

-- CreateIndex
CREATE UNIQUE INDEX "TeamMember_teamId_agentId_key" ON "TeamMember"("teamId", "agentId");

-- CreateIndex
CREATE INDEX "TeamEmailAccess_teamId_idx" ON "TeamEmailAccess"("teamId");

-- CreateIndex
CREATE INDEX "TeamEmailAccess_emailAddressId_idx" ON "TeamEmailAccess"("emailAddressId");

-- CreateIndex
CREATE UNIQUE INDEX "TeamEmailAccess_teamId_emailAddressId_key" ON "TeamEmailAccess"("teamId", "emailAddressId");

-- CreateIndex
CREATE INDEX "EmailAction_emailId_idx" ON "EmailAction"("emailId");

-- CreateIndex
CREATE INDEX "EmailAction_agentId_idx" ON "EmailAction"("agentId");

-- CreateIndex
CREATE INDEX "EmailAction_action_idx" ON "EmailAction"("action");

-- CreateIndex
CREATE INDEX "EmailAction_createdAt_idx" ON "EmailAction"("createdAt");

-- CreateIndex
CREATE INDEX "AgentStatistics_agentId_emailAddressId_date_idx" ON "AgentStatistics"("agentId", "emailAddressId", "date");

-- CreateIndex
CREATE INDEX "AgentStatistics_agentId_idx" ON "AgentStatistics"("agentId");

-- CreateIndex
CREATE INDEX "AgentStatistics_emailAddressId_idx" ON "AgentStatistics"("emailAddressId");

-- CreateIndex
CREATE INDEX "AgentStatistics_date_idx" ON "AgentStatistics"("date");

-- CreateIndex
CREATE UNIQUE INDEX "AgentStatistics_agentId_date_key" ON "AgentStatistics"("agentId", "date");

-- CreateIndex
CREATE INDEX "ProcessingJob_status_priority_createdAt_idx" ON "ProcessingJob"("status", "priority", "createdAt");

-- CreateIndex
CREATE INDEX "ProcessingJob_emailId_idx" ON "ProcessingJob"("emailId");

-- CreateIndex
CREATE INDEX "ProcessingJob_processingStartedAt_idx" ON "ProcessingJob"("processingStartedAt");

-- CreateIndex
CREATE INDEX "ProcessingJob_userEmail_status_idx" ON "ProcessingJob"("userEmail", "status");

-- CreateIndex
CREATE INDEX "EmailPresence_emailId_idx" ON "EmailPresence"("emailId");

-- CreateIndex
CREATE INDEX "EmailPresence_agentId_idx" ON "EmailPresence"("agentId");

-- CreateIndex
CREATE INDEX "EmailPresence_lastSeen_idx" ON "EmailPresence"("lastSeen");

-- CreateIndex
CREATE UNIQUE INDEX "EmailPresence_emailId_agentId_key" ON "EmailPresence"("emailId", "agentId");

-- CreateIndex
CREATE INDEX "ProcessingSession_status_updatedAt_idx" ON "ProcessingSession"("status", "updatedAt");

-- CreateIndex
CREATE INDEX "ProcessingSession_status_userEmail_idx" ON "ProcessingSession"("status", "userEmail");

-- CreateIndex
CREATE INDEX "ProcessingSession_userEmail_categoryId_idx" ON "ProcessingSession"("userEmail", "categoryId");

-- CreateIndex
CREATE INDEX "ReplyTemplate_adminId_idx" ON "ReplyTemplate"("adminId");

-- CreateIndex
CREATE INDEX "ReplyTemplate_category_idx" ON "ReplyTemplate"("category");

-- CreateIndex
CREATE INDEX "ReplyTemplate_isActive_priority_idx" ON "ReplyTemplate"("isActive", "priority");

-- CreateIndex
CREATE INDEX "ReplyTemplate_tags_idx" ON "ReplyTemplate"("tags");

-- CreateIndex
CREATE INDEX "AutoResponseRule_adminId_idx" ON "AutoResponseRule"("adminId");

-- CreateIndex
CREATE INDEX "AutoResponseRule_isActive_priority_idx" ON "AutoResponseRule"("isActive", "priority");

-- CreateIndex
CREATE INDEX "AutoResponseRule_ruleType_idx" ON "AutoResponseRule"("ruleType");

-- CreateIndex
CREATE INDEX "AutoResponseCondition_ruleId_idx" ON "AutoResponseCondition"("ruleId");

-- CreateIndex
CREATE INDEX "AutoResponseCondition_fieldType_idx" ON "AutoResponseCondition"("fieldType");

-- CreateIndex
CREATE INDEX "AutoResponseTemplate_adminId_idx" ON "AutoResponseTemplate"("adminId");

-- CreateIndex
CREATE INDEX "AutoResponseTemplate_isActive_priority_idx" ON "AutoResponseTemplate"("isActive", "priority");

-- CreateIndex
CREATE INDEX "AutoResponseTemplate_category_idx" ON "AutoResponseTemplate"("category");

-- CreateIndex
CREATE INDEX "AutoResponseTemplate_tone_idx" ON "AutoResponseTemplate"("tone");

-- CreateIndex
CREATE INDEX "AutoResponseAction_ruleId_order_idx" ON "AutoResponseAction"("ruleId", "order");

-- CreateIndex
CREATE UNIQUE INDEX "AutoResponseConfig_adminId_key" ON "AutoResponseConfig"("adminId");

-- CreateIndex
CREATE INDEX "AutoResponseConfig_adminId_idx" ON "AutoResponseConfig"("adminId");

-- CreateIndex
CREATE INDEX "AutoResponseLog_emailId_idx" ON "AutoResponseLog"("emailId");

-- CreateIndex
CREATE INDEX "AutoResponseLog_ruleId_idx" ON "AutoResponseLog"("ruleId");

-- CreateIndex
CREATE INDEX "AutoResponseLog_status_idx" ON "AutoResponseLog"("status");

-- CreateIndex
CREATE INDEX "AutoResponseLog_createdAt_idx" ON "AutoResponseLog"("createdAt");

-- CreateIndex
CREATE INDEX "AIRequest_status_idx" ON "AIRequest"("status");

-- CreateIndex
CREATE INDEX "AIRequest_clientId_idx" ON "AIRequest"("clientId");

-- CreateIndex
CREATE INDEX "AIRequest_type_idx" ON "AIRequest"("type");

-- CreateIndex
CREATE INDEX "AIRequest_createdAt_idx" ON "AIRequest"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "DraftSuggestion_emailId_key" ON "DraftSuggestion"("emailId");

-- CreateIndex
CREATE INDEX "DraftSuggestion_emailId_idx" ON "DraftSuggestion"("emailId");

-- CreateIndex
CREATE INDEX "DraftSuggestion_createdAt_idx" ON "DraftSuggestion"("createdAt");

-- AddForeignKey
ALTER TABLE "Email" ADD CONSTRAINT "Email_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Email" ADD CONSTRAINT "Email_emailAddressId_fkey" FOREIGN KEY ("emailAddressId") REFERENCES "EmailAddress"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Email" ADD CONSTRAINT "Email_userEmail_fkey" FOREIGN KEY ("userEmail") REFERENCES "User"("email") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Email" ADD CONSTRAINT "Email_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Email"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Category" ADD CONSTRAINT "Category_userEmail_fkey" FOREIGN KEY ("userEmail") REFERENCES "User"("email") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailAddress" ADD CONSTRAINT "EmailAddress_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "EmailAddress"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentEmailAccess" ADD CONSTRAINT "AgentEmailAccess_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "Agent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentEmailAccess" ADD CONSTRAINT "AgentEmailAccess_emailAddressId_fkey" FOREIGN KEY ("emailAddressId") REFERENCES "EmailAddress"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamMember" ADD CONSTRAINT "TeamMember_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "Agent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamMember" ADD CONSTRAINT "TeamMember_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamEmailAccess" ADD CONSTRAINT "TeamEmailAccess_emailAddressId_fkey" FOREIGN KEY ("emailAddressId") REFERENCES "EmailAddress"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamEmailAccess" ADD CONSTRAINT "TeamEmailAccess_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailAction" ADD CONSTRAINT "EmailAction_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "Agent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailAction" ADD CONSTRAINT "EmailAction_emailId_fkey" FOREIGN KEY ("emailId") REFERENCES "Email"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentStatistics" ADD CONSTRAINT "AgentStatistics_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "Agent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentStatistics" ADD CONSTRAINT "AgentStatistics_emailAddressId_fkey" FOREIGN KEY ("emailAddressId") REFERENCES "EmailAddress"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailReply" ADD CONSTRAINT "EmailReply_emailId_fkey" FOREIGN KEY ("emailId") REFERENCES "Email"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attachment" ADD CONSTRAINT "Attachment_emailId_fkey" FOREIGN KEY ("emailId") REFERENCES "Email"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailPresence" ADD CONSTRAINT "EmailPresence_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "Agent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReplyTemplate" ADD CONSTRAINT "ReplyTemplate_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "Admin"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AutoResponseRule" ADD CONSTRAINT "AutoResponseRule_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "AutoResponseTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AutoResponseRule" ADD CONSTRAINT "AutoResponseRule_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "Admin"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AutoResponseCondition" ADD CONSTRAINT "AutoResponseCondition_ruleId_fkey" FOREIGN KEY ("ruleId") REFERENCES "AutoResponseRule"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AutoResponseTemplate" ADD CONSTRAINT "AutoResponseTemplate_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "Admin"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AutoResponseAction" ADD CONSTRAINT "AutoResponseAction_ruleId_fkey" FOREIGN KEY ("ruleId") REFERENCES "AutoResponseRule"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AutoResponseConfig" ADD CONSTRAINT "AutoResponseConfig_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "Admin"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AutoResponseConfig" ADD CONSTRAINT "AutoResponseConfig_fallbackTemplateId_fkey" FOREIGN KEY ("fallbackTemplateId") REFERENCES "AutoResponseTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AutoResponseLog" ADD CONSTRAINT "AutoResponseLog_emailId_fkey" FOREIGN KEY ("emailId") REFERENCES "Email"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AutoResponseLog" ADD CONSTRAINT "AutoResponseLog_ruleId_fkey" FOREIGN KEY ("ruleId") REFERENCES "AutoResponseRule"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AutoResponseLog" ADD CONSTRAINT "AutoResponseLog_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "AutoResponseTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DraftSuggestion" ADD CONSTRAINT "DraftSuggestion_emailId_fkey" FOREIGN KEY ("emailId") REFERENCES "Email"("id") ON DELETE CASCADE ON UPDATE CASCADE;
