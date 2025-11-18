# AI Request Controller Design Document

## Overview

The AI Request Controller is a simple centralized service that replaces direct OpenAI API calls with a queue-based system that batches requests to a Qwen model. The design focuses on simplicity and effectiveness rather than complex orchestration.

## Architecture

### Simple Architecture

```mermaid
graph TB
    subgraph "Existing Services"
        Service1[Service 1]
        Service2[Service 2]
        ServiceN[Service N]
        Scripts[Scripts]
    end
    
    subgraph "AI Controller"
        API[Controller API]
        Queue[Request Queue]
        Processor[Batch Processor]
        DB[(Database)]
    end
    
    subgraph "AI Service"
        Qwen[Qwen API]
    end
    
    Service1 --> API
    Service2 --> API
    ServiceN --> API
    Scripts --> API
    
    API --> Queue
    Queue --> DB
    Processor --> DB
    Processor --> Qwen
```

## Components and Interfaces

### Controller API

**Responsibilities:**
- Accept AI requests from existing services
- Queue requests in database
- Provide status checking endpoint
- Return results when ready

**Key Endpoints:**
```typescript
// Submit request (replaces OpenAI calls)
POST /api/ai/request
{
  type: 'chat' | 'embedding' | 'completion',
  payload: any, // Same as OpenAI format
  clientId: string
}
Response: { requestId: string, status: 'queued' }

// Check status
GET /api/ai/request/:id
Response: { 
  status: 'queued' | 'processing' | 'completed' | 'failed',
  result?: any,
  error?: string 
}
```

### Batch Processor

**Responsibilities:**
- Check database for queued requests
- Group requests into batches (configurable size)
- Send batches to Qwen API
- Update request status and store results

**Processing Logic:**
1. Query database for requests with status 'queued'
2. Group by request type, limit by batch size (e.g., 5-10 requests)
3. Update status to 'processing'
4. Send batch to Qwen API
5. Parse results and update individual request records
6. Set status to 'completed' and store results

## Data Models

### Request Table
```sql
CREATE TABLE ai_requests (
  id VARCHAR(36) PRIMARY KEY,
  client_id VARCHAR(100),
  type VARCHAR(20), -- 'chat', 'embedding', 'completion'
  payload JSON,
  status VARCHAR(20), -- 'queued', 'processing', 'completed', 'failed'
  result JSON,
  error TEXT,
  created_at TIMESTAMP,
  updated_at TIMESTAMP,
  processed_at TIMESTAMP
);
```

### Simple Request Interface
```typescript
interface AIRequest {
  id: string;
  clientId: string;
  type: 'chat' | 'embedding' | 'completion';
  payload: any; // OpenAI-compatible format
  status: 'queued' | 'processing' | 'completed' | 'failed';
  result?: any;
  error?: string;
  createdAt: Date;
  updatedAt: Date;
}
```

## Implementation Strategy

### Phase 1: Discovery
- Scan codebase for OpenAI imports and API calls
- Document all usage locations
- Identify request patterns and types

### Phase 2: Controller Setup
- Create simple Express.js API server
- Set up database table for request queue
- Implement basic request submission and status endpoints

### Phase 3: Batch Processing
- Create background processor that runs every few seconds
- Implement batching logic for Qwen API calls
- Add status updates and result storage

### Phase 4: Migration
- Replace OpenAI calls with controller calls
- Update services to use async polling pattern
- Test and validate functionality

## Error Handling

### Simple Retry Logic
- If Qwen API fails, mark request as 'failed' with error message
- Optionally implement simple retry (update status back to 'queued')
- Log errors for debugging

### Batch Failure Handling
- If entire batch fails, mark all requests as 'failed'
- If partial batch fails, handle individual request failures
- Continue processing other queued requests

This design prioritizes simplicity and gets you up and running quickly while solving your core batching and centralization needs.