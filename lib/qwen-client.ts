/**
 * Unified Qwen API Client
 * Handles all AI request types and converts OpenAI format to Qwen format
 */

// Types for different request formats
interface OpenAIMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface OpenAIChatRequest {
  model: string;
  messages: OpenAIMessage[];
  temperature?: number;
  max_tokens?: number;
}

interface QwenRequest {
  prompt: string;
  max_tokens: number;
  temperature: number;
}

interface QwenResponse {
  generated_text: string;
}



// Unified request types
export type AIRequestType =
  | 'email_categorization'
  | 'chat_completion'
  | 'auto_response_generation'
  | 'reply_suggestion'
  | 'compose_suggestion';

export interface UnifiedAIRequest {
  id: string;
  type: AIRequestType;
  payload: any;
}

export interface UnifiedAIResponse {
  id: string;
  result: any;
  error?: string;
}

/**
 * Unified Qwen API Client
 */
export class QwenClient {
  private baseUrl: string;
  private timeout: number;
  private lastRequestTime: number = 0;
  private minRequestInterval: number = 1000; // Minimum 1 second between requests
  private failureCount: number = 0;
  private lastFailureTime: number = 0;
  private maxFailures: number = parseInt(process.env.QWEN_MAX_FAILURES || '3'); // Circuit breaker threshold
  private circuitBreakerTimeout: number = parseInt(process.env.QWEN_CIRCUIT_BREAKER_TIMEOUT || '60000');

  constructor(baseUrl: string = process.env.QWEN_API_URL || "https://qwen-server-709232397263.us-central1.run.app", timeout: number = 30000) {
    this.baseUrl = baseUrl;
    this.timeout = timeout;
    this.minRequestInterval = parseInt(process.env.QWEN_MIN_REQUEST_INTERVAL || '1000');
  }

  /**
   * Convert OpenAI chat completion format to Qwen prompt format
   */
  private convertOpenAIToQwen(openaiRequest: OpenAIChatRequest): QwenRequest {
    // Convert messages to a single prompt
    let prompt = '';

    for (const message of openaiRequest.messages) {
      switch (message.role) {
        case 'system':
          prompt += `System: ${message.content}\n\n`;
          break;
        case 'user':
          prompt += `User: ${message.content}\n\n`;
          break;
        case 'assistant':
          prompt += `Assistant: ${message.content}\n\n`;
          break;
      }
    }

    // Add final prompt for assistant response
    prompt += 'Assistant:';

    return {
      prompt: prompt.trim(),
      max_tokens: openaiRequest.max_tokens || 200,
      temperature: openaiRequest.temperature || 0.7
    };
  }

  /**
   * Create specialized prompts for different request types
   */
  private createSpecializedPrompt(type: AIRequestType, payload: any): QwenRequest {
    switch (type) {
      case 'email_categorization':
        return this.createCategorizationPrompt(payload);
      case 'chat_completion':
        return this.convertOpenAIToQwen(payload);
      case 'auto_response_generation':
        return this.createAutoResponsePrompt(payload);
      case 'reply_suggestion':
        return this.createReplySuggestionPrompt(payload);
      case 'compose_suggestion':
        return this.createComposeSuggestionPrompt(payload);
      default:
        throw new Error(`Unsupported request type: ${type}`);
    }
  }

  private createCategorizationPrompt(payload: any): QwenRequest {
    const { email, categories } = payload;

    console.log(`🔍 QWEN-DEBUG: Creating categorization prompt for email ${email.id}`)
    console.log(`🔍 QWEN-DEBUG: Email subject: "${email.subject}"`)
    console.log(`🔍 QWEN-DEBUG: Email sender: "${email.sender}"`)
    console.log(`🔍 QWEN-DEBUG: Email body length: ${email.body?.length || 0} chars`)
    console.log(`🔍 QWEN-DEBUG: Categories received: ${categories.length}`)
    categories.forEach((cat: any, index: number) => {
      console.log(`🔍 QWEN-DEBUG:   ${index + 1}. "${cat.name}" - "${cat.description || 'No description'}"`)
    })

    const categoryNames = categories.map((cat: any) => cat.name);

    // Simple and direct prompt based on the provided model
    const categoryList = categories.map((cat: any) =>
      `${cat.name}: ${cat.description || 'catégorie générale'}`
    ).join(', ');

    const prompt = `Classifie cet email en UNE SEULE catégorie basée sur son contexte (expéditeur, sujet, contenu). Choisis la catégorie qui correspond le mieux en se basant sur les mots clés et le contexte. Retourne UNIQUEMENT le nom de la catégorie.

Catégories : ${categoryList}

Email :
Expéditeur : ${email.sender}
Sujet : ${email.subject}
Contenu : ${email.body || 'Aucun contenu'}

Réponse : (un mot parmi: ${categoryNames.join(', ')})`;

    console.log(`🔍 QWEN-DEBUG: Final prompt length: ${prompt.length} chars`)
    console.log(`🔍 QWEN-DEBUG: Final prompt preview:`)
    console.log(`🔍 QWEN-DEBUG: "${prompt.substring(0, 500)}..."`)
    console.log(`🔍 QWEN-DEBUG: Prompt ends with: "...${prompt.substring(prompt.length - 100)}"`)

    return {
      prompt: prompt.trim(),
      max_tokens: 10000, // Unlimited tokens - let Qwen use as much as it wants
      temperature: 0.05 // Very low temperature for consistent categorization
    };
  }

  private analyzeEmailSender(sender: string): string {
    const domain = sender.split('@')[1]?.toLowerCase() || '';

    if (domain.includes('noreply') || domain.includes('no-reply')) {
      return 'Notification automatique';
    }
    if (domain.includes('support') || domain.includes('help')) {
      return 'Support client';
    }
    if (domain.includes('marketing') || domain.includes('promo')) {
      return 'Marketing/Commercial';
    }
    if (domain.includes('admin') || domain.includes('system')) {
      return 'Administratif/Système';
    }
    if (domain.includes('invoice') || domain.includes('billing')) {
      return 'Facturation';
    }

    return 'Contact personnel/professionnel';
  }

  private analyzeEmailSubject(subject: string): string {
    const subjectLower = subject.toLowerCase();

    if (subjectLower.includes('urgent') || subjectLower.includes('important')) {
      return 'Priorité élevée';
    }
    if (subjectLower.includes('facture') || subjectLower.includes('invoice') || subjectLower.includes('payment')) {
      return 'Transaction financière';
    }
    if (subjectLower.includes('meeting') || subjectLower.includes('réunion') || subjectLower.includes('rendez-vous')) {
      return 'Planification/Agenda';
    }
    if (subjectLower.includes('newsletter') || subjectLower.includes('promo') || subjectLower.includes('offer')) {
      return 'Communication marketing';
    }
    if (subjectLower.includes('security') || subjectLower.includes('sécurité') || subjectLower.includes('alert')) {
      return 'Sécurité/Alerte';
    }

    return 'Communication générale';
  }

  private analyzeEmailContent(content: string): string {
    const contentLower = content.toLowerCase();
    const wordCount = content.split(' ').length;

    if (wordCount < 10) {
      return 'Message court/automatique';
    }
    if (contentLower.includes('unsubscribe') || contentLower.includes('désabonner')) {
      return 'Newsletter/Marketing';
    }
    if (contentLower.includes('contract') || contentLower.includes('contrat') || contentLower.includes('agreement')) {
      return 'Document légal/contractuel';
    }
    if (contentLower.includes('project') || contentLower.includes('projet') || contentLower.includes('task')) {
      return 'Gestion de projet';
    }

    return 'Contenu informatif/conversationnel';
  }



  private createAutoResponsePrompt(payload: any): QwenRequest {
    const { systemPrompt, userPrompt, temperature, maxTokens } = payload;

    const prompt = `System: ${systemPrompt}\n\nUser: ${userPrompt}\n\nAssistant:`;

    return {
      prompt: prompt.trim(),
      max_tokens: maxTokens || 500,
      temperature: temperature || 0.7
    };
  }

  private createReplySuggestionPrompt(payload: any): QwenRequest {
    const { emailContent, systemPrompt, templateContext } = payload;

    const prompt = `System: ${systemPrompt}\n\nUser: ${emailContent}${templateContext}\n\nAssistant:`;

    return {
      prompt: prompt.trim(),
      max_tokens: 600,
      temperature: 0.7
    };
  }

  private createComposeSuggestionPrompt(payload: any): QwenRequest {
    const { systemPrompt, userPrompt } = payload;

    const prompt = `System: ${systemPrompt}\n\nUser: ${userPrompt}\n\nAssistant:`;

    return {
      prompt: prompt.trim(),
      max_tokens: 800,
      temperature: 0.7
    };
  }

  /**
   * Send a single request to Qwen API
   */
  async sendSingleRequest(request: UnifiedAIRequest): Promise<UnifiedAIResponse> {
    try {
      // Circuit breaker: check if we have too many recent failures
      const now = Date.now();
      if (this.failureCount >= this.maxFailures && (now - this.lastFailureTime) < this.circuitBreakerTimeout) {
        console.log(`🚫 Circuit breaker activated: ${this.failureCount} failures, waiting 60s`);
        return {
          id: request.id,
          result: null,
          error: 'Circuit breaker activated due to repeated server failures. Please try again later.'
        };
      }

      // Rate limiting: ensure minimum interval between requests
      const timeSinceLastRequest = now - this.lastRequestTime;
      if (timeSinceLastRequest < this.minRequestInterval) {
        const waitTime = this.minRequestInterval - timeSinceLastRequest;
        console.log(`⏱️ Rate limiting: waiting ${waitTime}ms before next request`);
        await new Promise(resolve => setTimeout(resolve, waitTime));
      }
      this.lastRequestTime = Date.now();

      const qwenRequest = this.createSpecializedPrompt(request.type, request.payload);

      console.log(`🚀 QWEN-DEBUG: Sending request to ${this.baseUrl}/predict`)
      console.log(`🚀 QWEN-DEBUG: Request body:`, JSON.stringify(qwenRequest, null, 2))

      const response = await fetch(`${this.baseUrl}/predict`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(qwenRequest),
        signal: AbortSignal.timeout(this.timeout)
      });

      console.log(`📥 QWEN-DEBUG: Response status: ${response.status}`);

      if (!response.ok) {
        throw new Error(`Qwen API error: ${response.status} ${response.statusText}`);
      }

      const result = await response.json();
      console.log(`📥 QWEN-DEBUG: Raw API response:`, JSON.stringify(result, null, 2))

      const generatedText = result.Content?.generated_text || result.generated_text || '';
      console.log(`📥 QWEN-DEBUG: Extracted text: "${generatedText}"`)

      const processedResult = this.processResult(request.type, generatedText.trim());
      console.log(`📥 QWEN-DEBUG: Processed result: "${processedResult}"`);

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

      console.log(`⚠️ Request failed (${this.failureCount}/${this.maxFailures}): ${error instanceof Error ? error.message : 'Unknown error'}`);

      return {
        id: request.id,
        result: null,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  /**
   * Send a batch of requests to Qwen API
   * For now, we'll process them sequentially since the Qwen server doesn't support batch processing
   */
  async sendBatchRequests(requests: UnifiedAIRequest[]): Promise<UnifiedAIResponse[]> {
    console.log(`🔄 Processing batch of ${requests.length} requests to Qwen API`);

    const results: UnifiedAIResponse[] = [];

    for (const request of requests) {
      try {
        const result = await this.sendSingleRequest(request);
        results.push(result);

        // Longer delay between requests to avoid overwhelming the server
        await new Promise(resolve => setTimeout(resolve, this.minRequestInterval));
      } catch (error) {
        results.push({
          id: request.id,
          result: null,
          error: error instanceof Error ? error.message : 'Unknown error'
        });
      }
    }

    return results;
  }

  /**
   * Process the result based on request type
   */
  private processResult(type: AIRequestType, rawResult: string): any {
    switch (type) {
      case 'email_categorization':
        return this.processCategorizationResult(rawResult);
      case 'chat_completion':
      case 'auto_response_generation':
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

    // Remove common prefixes and suffixes
    const prefixesToRemove = [
      'catégorie choisie:',
      'catégorie:',
      'réponse:',
      'classification:',
      'final answer:',
      'answer:',
      'result:',
      'category:',
      '**',
      '*',
      '-',
      '•',
      '1.',
      '2.',
      '3.',
      '4.',
      '5.'
    ];

    for (const prefix of prefixesToRemove) {
      if (cleanedResult.toLowerCase().startsWith(prefix)) {
        cleanedResult = cleanedResult.substring(prefix.length).trim();
      }
    }

    // Remove quotes and parentheses
    cleanedResult = cleanedResult.replace(/^["'`(]|["'`)]$/g, '').trim();

    // Remove any trailing punctuation except for category names that might end with punctuation
    cleanedResult = cleanedResult.replace(/[.!?;,]+$/, '').trim();

    // Handle multi-line responses - take the first meaningful line
    const lines = cleanedResult.split('\n').filter(line => line.trim().length > 0);
    if (lines.length > 0) {
      cleanedResult = lines[0].trim();
    }

    // Convert to lowercase for consistent matching
    return cleanedResult.toLowerCase();
  }



  /**
   * Health check for the Qwen API
   */
  async healthCheck(): Promise<boolean> {
    try {
      const testRequest: QwenRequest = {
        prompt: "Hello, are you working?",
        max_tokens: 10,
        temperature: 0.1
      };

      const response = await fetch(`${this.baseUrl}/predict`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(testRequest),
        signal: AbortSignal.timeout(5000)
      });

      return response.ok;
    } catch (error) {
      console.error('Qwen API health check failed:', error);
      return false;
    }
  }
}

// Export a default instance
export const qwenClient = new QwenClient();

// Export utility functions for backward compatibility
export async function callQwenAPI(prompt: string, maxTokens: number = 200, temperature: number = 0.7): Promise<string> {
  const request: UnifiedAIRequest = {
    id: `single_${Date.now()}`,
    type: 'chat_completion',
    payload: {
      model: 'qwen',
      messages: [{ role: 'user', content: prompt }],
      max_tokens: maxTokens,
      temperature
    }
  };

  const response = await qwenClient.sendSingleRequest(request);

  if (response.error) {
    throw new Error(response.error);
  }

  return response.result;
}

/**
 * Convert OpenAI chat completion request to Qwen format and process
 */
export async function processOpenAIChatCompletion(openaiRequest: any): Promise<string> {
  const request: UnifiedAIRequest = {
    id: `openai_compat_${Date.now()}`,
    type: 'chat_completion',
    payload: openaiRequest
  };

  const response = await qwenClient.sendSingleRequest(request);

  if (response.error) {
    throw new Error(response.error);
  }

  return response.result;
}