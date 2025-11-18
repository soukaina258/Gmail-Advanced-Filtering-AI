/**
 * AI Controller Client - Helper functions to replace OpenAI calls with AI Controller calls
 */

interface AIControllerRequest {
  type: 'chat' | 'embedding' | 'completion'
  payload: any
  clientId: string
}

interface AIControllerResponse {
  requestId: string
  status: string
}

interface AIControllerResult {
  id: string
  status: 'queued' | 'processing' | 'completed' | 'failed'
  type: string
  clientId: string
  result?: any
  error?: any
  createdAt: string
  updatedAt: string
  processedAt?: string
}

/**
 * Submit a request to the AI Controller (legacy format)
 */
export async function submitAIRequestLegacy(
  type: 'chat' | 'embedding' | 'completion',
  payload: any,
  clientId: string
): Promise<string> {
  return submitAIRequest({ type, payload }, clientId)
}

/**
 * Submit a request to the AI Controller
 */
export async function submitAIRequest(
  requestData: {
    type: 'email_categorization' | 'auto_response_generation' | 'reply_suggestion' | 'compose_suggestion';
    payload: any;
  } | {
    type: 'chat' | 'embedding' | 'completion';
    payload: any;
  },
  clientId?: string
): Promise<string> {
  // Route directly through the AI request processor instead of HTTP calls
  const { queueAIRequest } = await import("@/lib/ai-request-processor")
  
  let requestType: 'email_categorization' | 'auto_response_generation' | 'reply_suggestion' | 'compose_suggestion'
  
  // Handle new direct type specification
  if ('type' in requestData && ['email_categorization', 'auto_response_generation', 'reply_suggestion', 'compose_suggestion'].includes(requestData.type)) {
    requestType = requestData.type as any
  } else {
    // Legacy support for old format
    const type = requestData.type as 'chat' | 'embedding' | 'completion'
    const finalClientId = clientId || `client_${Date.now()}`
    
    if (type === 'chat') {
      // Determine the specific type based on the payload or clientId
      if (finalClientId.includes('auto_response')) {
        requestType = 'auto_response_generation'
      } else if (finalClientId.includes('reply_suggestion')) {
        requestType = 'reply_suggestion'
      } else if (finalClientId.includes('compose_suggestion')) {
        requestType = 'compose_suggestion'
      } else {
        requestType = 'auto_response_generation' // Default for chat requests
      }
    } else {
      requestType = 'auto_response_generation' // Default for other types
    }
  }
  
  // Queue the request directly
  const requestId = await queueAIRequest(requestType, requestData.payload, clientId || `client_${Date.now()}`)
  return requestId
}

/**
 * Get the status and result of an AI request
 */
export async function getAIRequestStatus(requestId: string): Promise<AIControllerResult> {
  // Use the AI request processor directly instead of HTTP calls
  const { getAIRequestStatus: getStatus } = await import("@/lib/ai-request-processor")
  
  const result = await getStatus(requestId)
  
  return {
    status: result.status,
    result: result.result,
    error: result.error
  }
}

/**
 * Poll for AI request completion with timeout
 */
export async function waitForAICompletion(
  requestId: string,
  timeoutMs: number = 30000,
  pollIntervalMs: number = 1000
): Promise<any> {
  const startTime = Date.now()

  while (Date.now() - startTime < timeoutMs) {
    const status = await getAIRequestStatus(requestId)

    if (status.status === 'completed') {
      return status.result
    }

    if (status.status === 'failed') {
      throw new Error(`AI request failed: ${JSON.stringify(status.error)}`)
    }

    // Wait before polling again
    await new Promise(resolve => setTimeout(resolve, pollIntervalMs))
  }

  throw new Error(`AI request timed out after ${timeoutMs}ms`)
}


/**
 * Helper function to replace OpenAI embeddings with AI Controller
 */
export async function createEmbedding(
  input: string,
  options: {
    model?: string
    clientId: string
    timeout?: number
  }
): Promise<number[]> {
  const payload = {
    model: options.model || 'text-embedding-ada-002',
    input
  }

  const requestId = await submitAIRequest('embedding', payload, options.clientId)
  const result = await waitForAICompletion(requestId, options.timeout || 30000)

  // Extract the embedding from the result
  if (result && result.data && result.data[0] && result.data[0].embedding) {
    return result.data[0].embedding
  }

  throw new Error('Invalid embedding response format')
}

/**
 * Helper function to replace OpenAI completions with AI Controller
 */
export async function createCompletion(
  prompt: string,
  options: {
    model?: string
    temperature?: number
    max_tokens?: number
    clientId: string
    timeout?: number
  }
): Promise<string> {
  const payload = {
    model: options.model || 'gpt-3.5-turbo-instruct',
    prompt,
    temperature: options.temperature || 0.7,
    max_tokens: options.max_tokens || 500
  }

  const requestId = await submitAIRequest('completion', payload, options.clientId)
  const result = await waitForAICompletion(requestId, options.timeout || 30000)

  // Extract the text from the result
  if (result && result.choices && result.choices[0] && result.choices[0].text) {
    return result.choices[0].text
  }

  // Fallback for direct string results
  return result || ''
}