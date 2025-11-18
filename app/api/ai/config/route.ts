import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { aiOrchestrator } from '@/lib/ai-orchestrator';
import { configureAIProcessor, getAIProcessorConfig } from '@/lib/ai-request-processor';

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    
    if (!session?.user?.email) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Get current configuration
    const orchestratorConfig = aiOrchestrator.getConfig();
    const processorConfig = getAIProcessorConfig();

    return NextResponse.json({
      orchestrator: orchestratorConfig,
      processor: processorConfig
    });
  } catch (error) {
    console.error('❌ Error getting AI configuration:', error);
    return NextResponse.json({ 
      error: 'Failed to get AI configuration' 
    }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    
    if (!session?.user?.email) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const { orchestrator: orchestratorConfig, processor: processorConfig, resetCircuitBreaker } = body;

    // Reset circuit breaker if requested
    if (resetCircuitBreaker) {
      const { geminiClient } = await import('@/lib/gemini-client');
      geminiClient.resetCircuitBreaker();
      console.log('🔄 Circuit breaker reset requested');
    }

    // Update orchestrator configuration
    if (orchestratorConfig) {
      aiOrchestrator.updateConfig(orchestratorConfig);
      console.log('🔧 Orchestrator configuration updated');
    }

    // Update processor configuration
    if (processorConfig) {
      configureAIProcessor(processorConfig);
      console.log('🔧 Processor configuration updated');
    }

    // Return updated configuration
    const updatedOrchestratorConfig = aiOrchestrator.getConfig();
    const updatedProcessorConfig = getAIProcessorConfig();

    return NextResponse.json({
      message: 'AI configuration updated successfully',
      orchestrator: updatedOrchestratorConfig,
      processor: updatedProcessorConfig,
      circuitBreakerReset: !!resetCircuitBreaker
    });
  } catch (error) {
    console.error('❌ Error updating AI configuration:', error);
    return NextResponse.json({ 
      error: 'Failed to update AI configuration' 
    }, { status: 500 });
  }
}