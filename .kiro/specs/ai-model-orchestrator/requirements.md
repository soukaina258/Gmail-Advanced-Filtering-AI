# Requirements Document

## Introduction

This document defines the requirements for a simple AI Request Controller that centralizes OpenAI API calls and replaces them with calls to a Qwen model. The system focuses on finding existing OpenAI usage, creating a centralized controller, and implementing basic batching with database queue management.

## Glossary

- **AI_Controller**: The central service that receives, queues, and batches AI requests to the Qwen model
- **Qwen_API**: The fine-tuned Qwen model API hosted on Google Cloud Run
- **Request_Queue**: Database table storing pending AI requests
- **Batch_Size**: Number of requests processed together to optimize Qwen API usage

## Requirements

### Requirement 1

**User Story:** As a developer, I want to identify all OpenAI API usage in my codebase, so that I can replace them with centralized controller calls.

#### Acceptance Criteria

1. THE system SHALL scan all project files for OpenAI API imports and usage
2. THE system SHALL identify direct OpenAI API calls (chat completions, embeddings, etc.)
3. THE system SHALL document each OpenAI usage location with file path and line number
4. THE system SHALL categorize usage by request type (text generation, embeddings, etc.)

### Requirement 2

**User Story:** As a developer, I want a centralized AI controller, so that all AI requests go through a single point of control.

#### Acceptance Criteria

1. THE AI_Controller SHALL provide a unified API endpoint for AI requests
2. THE AI_Controller SHALL accept requests with the same interface as OpenAI API
3. THE AI_Controller SHALL queue incoming requests in a database table
4. THE AI_Controller SHALL return a request ID immediately upon receiving a request
5. THE AI_Controller SHALL provide a status endpoint to check request progress

### Requirement 3

**User Story:** As a system operator, I want the controller to batch requests, so that I can optimize Qwen API usage and prevent overload.

#### Acceptance Criteria

1. THE AI_Controller SHALL process queued requests in configurable batch sizes
2. THE AI_Controller SHALL send batches to the Qwen_API when batch size is reached or timeout occurs
3. THE AI_Controller SHALL update request status to 'processing' when sending to Qwen_API
4. THE AI_Controller SHALL update request status to 'completed' when results are received
5. THE AI_Controller SHALL store results in the database for retrieval

### Requirement 4

**User Story:** As a developer, I want to replace OpenAI calls with controller calls, so that all requests go through the centralized system.

#### Acceptance Criteria

1. THE system SHALL replace OpenAI API calls with AI_Controller API calls
2. THE system SHALL maintain the same request/response interface for backward compatibility
3. THE system SHALL handle async processing by polling the status endpoint
4. THE system SHALL retrieve results once processing is completed