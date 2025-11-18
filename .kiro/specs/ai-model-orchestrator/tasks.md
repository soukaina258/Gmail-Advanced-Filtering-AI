# Implementation Plan

- [x] 1. Scan codebase for OpenAI API usage





  - Search all project files for OpenAI imports (openai, @openai/api, etc.)
  - Identify direct API calls to OpenAI endpoints (chat.completions.create, embeddings.create, etc.)
  - Document each usage location with file path, line number, and request type
  - Create a mapping of current OpenAI usage patterns
  - _Requirements: 1.1, 1.2, 1.3, 1.4_

- [x] 2. Extend existing database schema for AI requests






  - Add ai_requests table to existing Prisma schema
  - Include required columns (id, client_id, type, payload, status, result, error, timestamps)
  - Run database migration to create new table
  - Update Prisma client types
  - _Requirements: 2.1, 2.2, 2.3_

- [x] 3. Create AI Controller API routes






  - Create app/api/ai-controller/request/route.ts for submitting AI requests
  - Create app/api/ai-controller/status/[id]/route.ts for checking request status
  - Implement request validation and queuing logic using existing Prisma setup
  - Add request ID generation and database storage
  - Ensure API accepts OpenAI-compatible request formats
  - _Requirements: 2.1, 2.2, 2.5_

- [ ] 4. Enhance existing AI request processor





  - Extend lib/ai-request-processor.ts to use database instead of in-memory queue
  - Update existing queueAIRequest function to store requests in database
  - Modify processQueue function to query database for pending requests
  - Update batch processing logic to work with database records
  - _Requirements: 3.1, 3.2, 3.3_

- [ ] 5. Update Qwen API integration to handle all request types





  - Modify existing Qwen API calls in lib/ai-filter.ts to use unified format
  - Create unified Qwen API client that handles all request types (categorization, prioritization, chat completions)
  - Implement request formatting to convert OpenAI format to Qwen format
  - Add batch processing capability for multiple requests
  - _Requirements: 3.2, 3.4, 3.5_
- [x] 6. Implement result processing and storage




- [ ] 6. Implement result processing and storage

  - Update database records with Qwen API results and 'completed' status
  - Handle partial batch failures (some succeed, some fail)
  - Store error messages for failed requests in database
  - Create getAIRequestResult function to retrieve completed results
  - _Requirements: 3.4, 3.5_

- [x] 7. Replace OpenAI calls in existing services






  - Update lib/auto-response-engine.ts to use AI Controller instead of OpenAI
  - Update app/api/ai-suggestions/route.ts to use AI Controller
  - Update app/api/ai-compose-suggestions/route.ts to use AI Controller
  - Modify lib/ai-request-processor.ts functions to route through Controller
  - Test each replaced service to ensure functionality works
  - _Requirements: 4.1, 4.2, 4.3, 4.4_

- [ ] 8. Add error handling and monitoring
  - Implement retry logic for failed Qwen API calls
  - Add comprehensive logging for debugging
  - Create health check endpoint at app/api/ai-controller/health/route.ts
  - Add monitoring for queue depth and processing times
  - Handle edge cases (malformed requests, timeouts, etc.)
  - _Requirements: 3.3, 3.4, 3.5_

- [ ] 9. Test and validate the system
  - Test end-to-end flow with real requests through existing API routes
  - Validate that all replaced OpenAI calls work correctly with Qwen backend
  - Monitor system performance and adjust batch sizes if needed
  - Test error handling and retry mechanisms
  - Verify database operations and cleanup
  - _Requirements: 2.1, 3.1, 4.1_

- [x] 10. Clean up and optimize






  - Remove unused OpenAI imports and dependencies
  - Update environment variables documentation
  - Add configuration options for batch sizes and processing intervals
  - Optimize database queries and add indexes if needed
  - Document the new AI Controller system
  - _Requirements: 4.1, 4.2_