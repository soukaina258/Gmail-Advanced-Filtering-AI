/**
 * AI Orchestrator - Routes requests between Qwen and Gemini based on task type and batch size
 */

import { qwenClient } from './qwen-client';
import { geminiClient } from './gemini-client';
import type { UnifiedAIRequest, UnifiedAIResponse, AIRequestType } from './qwen-client';

interface OrchestratorConfig {
  geminiBatchThreshold: number;
  geminiEnabledTasks: AIRequestType[];
  qwenEnabledTasks: AIRequestType[];
  geminiEnabled: boolean;
  qwenEnabled: boolean;
}

export class AIOrchestrator {
  private config: OrchestratorConfig;

  constructor() {
    this.config = this.loadConfig();
  }

  private loadConfig(): OrchestratorConfig {
    // Fixed routing: Gemini for categorization only, Qwen for suggestions & auto-responses
    const geminiEnabledTasks: AIRequestType[] = ['email_categorization'];
    const qwenEnabledTasks: AIRequestType[] = ['auto_response_generation', 'reply_suggestion', 'compose_suggestion'];

    return {
      geminiBatchThreshold: 1, // Not used anymore, but kept for compatibility
      geminiEnabledTasks,
      qwenEnabledTasks,
      geminiEnabled: !!process.env.GEMINI_API_KEY,
      qwenEnabled: !!process.env.QWEN_API_URL
    };
  }

  /**
   * Determine which AI service should handle a request
   */
  private shouldUseGemini(request: UnifiedAIRequest, batchSize: number): boolean {
    // Check if Gemini is enabled and configured
    if (!this.config.geminiEnabled) {
      return false;
    }

    // ALWAYS use Gemini for categorization - no batch size limits
    if (request.type === 'email_categorization') {
      console.log(`🔮 GEMINI: Routing categorization request to Gemini (batch size: ${batchSize})`);
      return true;
    }

    // All suggestions go to Qwen
    if (request.type === 'reply_suggestion' || request.type === 'compose_suggestion') {
      return false;
    }

    // All other requests go to Qwen
    return false;
  }

  /**
   * Route a single request to the appropriate AI service
   */
  async routeSingleRequest(request: UnifiedAIRequest): Promise<UnifiedAIResponse> {
    const shouldUseGemini = this.shouldUseGemini(request, 1);
    
    if (shouldUseGemini) {
      console.log(`🔮 Routing single request ${request.id} (${request.type}) to Gemini`);
      return await geminiClient.sendSingleRequest(request);
    } else {
      console.log(`🤖 Routing single request ${request.id} (${request.type}) to Qwen`);
      return await qwenClient.sendSingleRequest(request);
    }
  }

  /**
   * Route a batch of requests to the appropriate AI service(s)
   */
  async routeBatchRequests(requests: UnifiedAIRequest[]): Promise<UnifiedAIResponse[]> {
    if (requests.length === 0) {
      return [];
    }

    console.log(`🎯 Orchestrating batch of ${requests.length} requests`);

    // Group requests by target service
    const geminiRequests: UnifiedAIRequest[] = [];
    const qwenRequests: UnifiedAIRequest[] = [];

    for (const request of requests) {
      if (this.shouldUseGemini(request, requests.length)) {
        geminiRequests.push(request);
      } else {
        qwenRequests.push(request);
      }
    }

    console.log(`📊 Routing: ${geminiRequests.length} to Gemini, ${qwenRequests.length} to Qwen`);

    // Process both batches in parallel
    const [geminiResults, qwenResults] = await Promise.all([
      geminiRequests.length > 0 ? geminiClient.sendBatchRequests(geminiRequests) : Promise.resolve([]),
      qwenRequests.length > 0 ? qwenClient.sendBatchRequests(qwenRequests) : Promise.resolve([])
    ]);

    // Combine and sort results to match original request order
    const allResults = [...geminiResults, ...qwenResults];
    const resultMap = new Map(allResults.map(result => [result.id, result]));
    
    return requests.map(request => {
      const result = resultMap.get(request.id);
      if (!result) {
        return {
          id: request.id,
          result: null,
          error: 'No result found for request'
        };
      }
      return result;
    });
  }

  /**
   * Get routing statistics for monitoring
   */
  getRoutingStats(requests: UnifiedAIRequest[]): {
    total: number;
    gemini: number;
    qwen: number;
    byType: Record<string, { gemini: number; qwen: number }>;
  } {
    const stats = {
      total: requests.length,
      gemini: 0,
      qwen: 0,
      byType: {} as Record<string, { gemini: number; qwen: number }>
    };

    for (const request of requests) {
      if (!stats.byType[request.type]) {
        stats.byType[request.type] = { gemini: 0, qwen: 0 };
      }

      if (this.shouldUseGemini(request, requests.length)) {
        stats.gemini++;
        stats.byType[request.type].gemini++;
      } else {
        stats.qwen++;
        stats.byType[request.type].qwen++;
      }
    }

    return stats;
  }

  /**
   * Health check for both AI services
   */
  async healthCheck(): Promise<{
    gemini: { available: boolean; error?: string };
    qwen: { available: boolean; error?: string };
    orchestrator: { configured: boolean; routing: string };
  }> {
    const [geminiHealth, qwenHealth] = await Promise.allSettled([
      this.config.geminiEnabled ? geminiClient.healthCheck() : Promise.resolve(false),
      this.config.qwenEnabled ? qwenClient.healthCheck() : Promise.resolve(false)
    ]);

    return {
      gemini: {
        available: geminiHealth.status === 'fulfilled' && geminiHealth.value,
        error: geminiHealth.status === 'rejected' ? geminiHealth.reason?.message : undefined
      },
      qwen: {
        available: qwenHealth.status === 'fulfilled' && qwenHealth.value,
        error: qwenHealth.status === 'rejected' ? qwenHealth.reason?.message : undefined
      },
      orchestrator: {
        configured: this.config.geminiEnabled || this.config.qwenEnabled,
        routing: `Gemini: ${this.config.geminiEnabledTasks.join(', ')} (batch ≥${this.config.geminiBatchThreshold}), Qwen: ${this.config.qwenEnabledTasks.join(', ')}`
      }
    };
  }

  /**
   * Update configuration at runtime
   */
  updateConfig(newConfig: Partial<OrchestratorConfig>): void {
    this.config = { ...this.config, ...newConfig };
    console.log('🔧 AI Orchestrator configuration updated:', this.config);
  }

  /**
   * Get current configuration
   */
  getConfig(): OrchestratorConfig {
    return { ...this.config };
  }
}

// Export a default instance
export const aiOrchestrator = new AIOrchestrator();