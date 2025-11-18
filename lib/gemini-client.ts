/**
 * Gemini 2.5 Flash API Client
 * Handles batch processing for categorization and suggestions
 */

import { UnifiedAIRequest, UnifiedAIResponse, AIRequestType } from './qwen-client';

interface GeminiMessage {
  role: 'user' | 'model';
  parts: Array<{ text: string }>;
}

interface GeminiRequest {
  contents: GeminiMessage[];
  generationConfig?: {
    temperature?: number;
    topP?: number;
    topK?: number;
  };
  safetySettings?: Array<{
    category: string;
    threshold: string;
  }>;
}

interface GeminiResponse {
  candidates: Array<{
    content: {
      parts: Array<{ text: string }>;
      role: string;
    };
    finishReason: string;
    index: number;
    safetyRatings: Array<{
      category: string;
      probability: string;
    }>;
  }>;
  promptFeedback?: {
    safetyRatings: Array<{
      category: string;
      probability: string;
    }>;
  };
}



export class GeminiClient {
  private apiKey: string;
  private baseUrl: string;
  private model: string;
  private timeout: number;
  private lastRequestTime: number = 0;
  private minRequestInterval: number = 200; // 300 RPM = 5 requests per second = 200ms between requests
  private failureCount: number = 0;
  private lastFailureTime: number = 0;
  private maxFailures: number = 10; // Allow more failures before circuit breaker
  private circuitBreakerTimeout: number = 5000; // 5 seconds timeout

  constructor(
    apiKey: string = process.env.GEMINI_API_KEY || '',
    model: string = process.env.GEMINI_MODEL || 'gemini-1.5-flash',
    baseUrl: string = process.env.GEMINI_API_URL || 'https://generativelanguage.googleapis.com/v1beta',
    timeout: number = 30000
  ) {
    if (!apiKey) {
      throw new Error('Gemini API key is required');
    }

    this.apiKey = apiKey;
    this.baseUrl = baseUrl;
    this.model = model;
    this.timeout = timeout;
  }

  /**
   * Create specialized prompts for different request types
   */
  private createGeminiRequest(type: AIRequestType, payload: any): GeminiRequest {
    switch (type) {
      case 'email_categorization':
        return this.createCategorizationRequest(payload);
      case 'auto_response_generation':
        return this.createAutoResponseRequest(payload);
      case 'reply_suggestion':
        return this.createReplySuggestionRequest(payload);
      case 'compose_suggestion':
        return this.createComposeSuggestionRequest(payload);
      default:
        throw new Error(`Unsupported request type for Gemini: ${type}`);
    }
  }

  private createCategorizationRequest(payload: any): GeminiRequest {
    const { email, categories } = payload;

    // Extract key content from email body (first 200 chars, focus on meaningful content)
    let emailContent = (email.body || '').replace(/\s+/g, ' ').trim();
    if (emailContent.length > 200) {
      emailContent = emailContent.substring(0, 200) + '...';
    }

    // Build category list with ONLY names (no descriptions to avoid confusion)
    const categoryList = categories.map((cat: any) => cat.name).join(', ');

    const prompt = `Classify this email into ONE category. Reply with ONLY the exact category name.

Available categories: ${categoryList}

EMAIL:
From: ${email.sender}
Subject: ${email.subject}
Content: ${emailContent}

Category:`;

    return {
      contents: [
        {
          role: 'user',
          parts: [{ text: prompt }]
        }
      ],
      generationConfig: {
        temperature: 0.0, // More deterministic
        topP: 0.5,        // More focused
        topK: 5           // Fewer options
      }
    };
  }

  private createAutoResponseRequest(payload: any): GeminiRequest {
    const { systemPrompt, userPrompt, temperature = 0.7, max_tokens = 500 } = payload;

    // Combine system and user prompts for Gemini
    const prompt = `${systemPrompt}

${userPrompt}

Generate a professional email response:`;

    return {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { 
        temperature: temperature, 
        topP: 0.9, 
        topK: 40 
      }
    };
  }

  private createReplySuggestionRequest(payload: any): GeminiRequest {
    const { emailContent, systemPrompt, templateContext } = payload;

    const prompt = `${systemPrompt}

Email to reply to:
${emailContent}

${templateContext || ''}

Generate an appropriate reply:`;

    return {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.7, topP: 0.9, topK: 40 }
    };
  }

  private createComposeSuggestionRequest(payload: any): GeminiRequest {
    const { systemPrompt, userPrompt } = payload;

    const prompt = `${systemPrompt}

${userPrompt}

Generate the email content:`;

    return {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.7, topP: 0.9, topK: 40 }
    };
  }

  /**
   * Send a single request to Gemini API
   */
  async sendSingleRequest(request: UnifiedAIRequest): Promise<UnifiedAIResponse> {
    try {
      // Circuit breaker check
      const now = Date.now();
      if (this.failureCount >= this.maxFailures && (now - this.lastFailureTime) < this.circuitBreakerTimeout) {
        console.log(`🚫 Gemini circuit breaker activated: ${this.failureCount} failures`);
        return {
          id: request.id,
          result: null,
          error: 'Gemini circuit breaker activated due to repeated failures. Please try again later.'
        };
      }

      // Rate limiting
      const timeSinceLastRequest = now - this.lastRequestTime;
      if (timeSinceLastRequest < this.minRequestInterval) {
        const waitTime = this.minRequestInterval - timeSinceLastRequest;
        await new Promise(resolve => setTimeout(resolve, waitTime));
      }
      this.lastRequestTime = Date.now();

      const geminiRequest = this.createGeminiRequest(request.type, request.payload);
      const url = `${this.baseUrl}/models/${this.model}:generateContent?key=${this.apiKey}`;

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(geminiRequest),
        signal: AbortSignal.timeout(this.timeout)
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Gemini API error: ${response.status} ${response.statusText} - ${errorText}`);
      }

      const result: GeminiResponse = await response.json();

      console.log('🔍 Gemini API Response:', JSON.stringify(result, null, 2));

      if (!result.candidates || result.candidates.length === 0) {
        throw new Error('No candidates returned from Gemini API');
      }

      const candidate = result.candidates[0];

      // Handle MAX_TOKENS - try to extract any partial response
      if (candidate.finishReason === 'MAX_TOKENS') {
        console.log('⚠️ Gemini response truncated due to MAX_TOKENS, trying to extract partial response');
        // Don't throw error, try to use partial response
      }

      // Handle missing parts array in response
      if (!candidate.content || !candidate.content.parts || candidate.content.parts.length === 0) {
        console.log('⚠️ No content in Gemini response, defaulting to "Autre"');
        return {
          id: request.id,
          result: 'Autre'
        };
      }

      const generatedText = candidate.content.parts[0].text || '';
      const processedResult = this.processResult(request.type, generatedText.trim()) || 'Autre';

      // Reset failure count on success
      this.failureCount = 0;

      return {
        id: request.id,
        result: processedResult
      };
    } catch (error) {
      // Track failures for circuit breaker
      this.failureCount++;
      this.lastFailureTime = Date.now();

      console.log(`⚠️ Gemini request failed (${this.failureCount}/${this.maxFailures}): ${error instanceof Error ? error.message : 'Unknown error'}`);

      return {
        id: request.id,
        result: null,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  /**
   * Send a batch of requests to Gemini API using parallel processing
   * Note: Real Gemini Batch API is async with 24h turnaround, so we use parallel individual requests
   */
  async sendBatchRequests(requests: UnifiedAIRequest[]): Promise<UnifiedAIResponse[]> {
    console.log(`🔄 Processing batch of ${requests.length} requests to Gemini API using parallel mode`);

    // Circuit breaker check
    const now = Date.now();
    if (this.failureCount >= this.maxFailures && (now - this.lastFailureTime) < this.circuitBreakerTimeout) {
      console.log(`🚫 Gemini circuit breaker activated: ${this.failureCount} failures`);
      return requests.map(request => ({
        id: request.id,
        result: null,
        error: 'Gemini circuit breaker activated due to repeated failures. Please try again later.'
      }));
    }

    const results: UnifiedAIResponse[] = [];

    // Process requests in smaller chunks to avoid overwhelming Gemini
    const chunkSize = 5; // Process 5 requests at a time
    for (let i = 0; i < requests.length; i += chunkSize) {
      const chunk = requests.slice(i, i + chunkSize);

      console.log(`🔮 Processing Gemini chunk ${Math.floor(i / chunkSize) + 1}: ${chunk.length} requests`);

      // Process chunk sequentially to avoid rate limits
      const chunkResults = [];
      for (const request of chunk) {
        const result = await this.sendSingleRequest(request);
        chunkResults.push(result);
        // Small delay between requests
        await new Promise(resolve => setTimeout(resolve, 300));
      }

      results.push(...chunkResults);

      // Wait 2 seconds between chunks
      if (i + chunkSize < requests.length) {
        console.log(`⏳ Waiting 2 seconds before next chunk...`);
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
    }

    const successCount = results.filter(r => !r.error).length;
    console.log(`✅ Gemini parallel batch completed: ${successCount}/${results.length} successful`);

    return results;
  }

  /**
   * Process the result based on request type
   */
  private processResult(type: AIRequestType, rawResult: string): any {
    switch (type) {
      case 'email_categorization':
        return this.processCategorizationResult(rawResult);
      case 'reply_suggestion':
      case 'compose_suggestion':
        return rawResult;
      default:
        return rawResult;
    }
  }

  private processCategorizationResult(result: string): string {
    // Enhanced result processing with better cleaning and validation
    let cleanedResult = result.trim();

    // Remove common prefixes and formatting
    const prefixesToRemove = [
      'final answer:',
      'category:',
      'answer:',
      'result:',
      'classification:',
      'selected category:',
      'chosen category:',
      '**',
      '*',
      '-',
      '•',
      '1.',
      '2.',
      '3.',
      '4.',
      '5.',
      '6.',
      '7.',
      '8.',
      '9.',
      '10.'
    ];

    for (const prefix of prefixesToRemove) {
      const regex = new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*`, 'i');
      cleanedResult = cleanedResult.replace(regex, '').trim();
    }

    // Remove markdown formatting and quotes
    cleanedResult = cleanedResult.replace(/^\*\*|\*\*$/g, ''); // Remove bold markdown
    cleanedResult = cleanedResult.replace(/^["'`(]|["'`)]$/g, ''); // Remove quotes and parentheses
    cleanedResult = cleanedResult.replace(/[.!?;,]+$/, ''); // Remove trailing punctuation

    // Handle multi-line responses - extract the category name
    const lines = cleanedResult.split('\n').filter(line => line.trim().length > 0);
    if (lines.length > 0) {
      // Look for the shortest meaningful line (likely the category name)
      const meaningfulLines = lines.filter(line =>
        line.trim().length > 2 &&
        line.trim().length < 50 &&
        !line.toLowerCase().includes('based on') &&
        !line.toLowerCase().includes('analysis') &&
        !line.toLowerCase().includes('considering')
      );

      if (meaningfulLines.length > 0) {
        cleanedResult = meaningfulLines[0].trim();
      } else {
        cleanedResult = lines[0].trim();
      }
    }

    // Final cleanup
    cleanedResult = cleanedResult.trim();

    // Take only the first word/phrase (category name)
    const firstLine = cleanedResult.split('\n')[0].trim();
    if (firstLine) {
      cleanedResult = firstLine;
    }

    // Remove any colons or descriptions after the category name
    if (cleanedResult.includes(':')) {
      cleanedResult = cleanedResult.split(':')[0].trim();
    }

    // Convert to lowercase for consistent matching
    return cleanedResult.toLowerCase();
  }

  /**
   * Health check for the Gemini API
   */
  async healthCheck(): Promise<boolean> {
    try {
      const testRequest: GeminiRequest = {
        contents: [
          {
            role: 'user',
            parts: [{ text: 'Hello, are you working? Please respond with just "yes".' }]
          }
        ],
        generationConfig: {
          temperature: 0.1
        }
      };

      const url = `${this.baseUrl}/models/${this.model}:generateContent?key=${this.apiKey}`;

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(testRequest),
        signal: AbortSignal.timeout(5000)
      });

      return response.ok;
    } catch (error) {
      console.error('Gemini API health check failed:', error);
      return false;
    }
  }

  /**
   * Reset circuit breaker (useful after fixing configuration issues)
   */
  resetCircuitBreaker(): void {
    this.failureCount = 0;
    this.lastFailureTime = 0;
    console.log('🔄 Gemini circuit breaker reset');
  }

  /**
   * Get supported request types for this client
   */
  getSupportedTypes(): AIRequestType[] {
    return ['email_categorization', 'reply_suggestion', 'compose_suggestion'];
  }
}

// Export a default instance
export const geminiClient = new GeminiClient();