import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { z } from 'zod';
import { StreamProcessor } from '../services/StreamProcessor';
import { RiskAnalyzer } from '../services/RiskAnalyzer';
import { AlertManager } from '../services/AlertManager';
import { BlockchainManager } from '../services/BlockchainManager';

const dataRoutes = new Hono();

// CORS 설정
dataRoutes.use('/api/*', cors());

// 이벤트 데이터 스키마
const EventDataSchema = z.object({
  id: z.string(),
  content: z.string().min(1),
  source: z.enum(['customer_feedback', 'social_media', 'financial_report', 'regulatory_filing', 'internal_audit', 'market_data']),
  timestamp: z.string().datetime(),
  stakeholderType: z.enum(['investor', 'regulator', 'customer', 'employee', 'media', 'competitor', 'partner']),
  dataType: z.string(),
  metadata: z.object({}).passthrough().optional()
});

// 리스크 분석 스키마
const RiskAnalysisSchema = z.object({
  stakeholderType: z.enum(['investor', 'regulator', 'customer', 'employee', 'media', 'competitor']),
  sentimentData: z.array(z.object({
    id: z.string(),
    content: z.string(),
    timestamp: z.string().datetime(),
    sentiment: z.object({
      score: z.number(),
      magnitude: z.number(),
      emotions: z.array(z.string())
    })
  })),
  financialData: z.object({
    debtRatio: z.number().optional(),
    currentRatio: z.number().optional(),
    roe: z.number().optional()
  }).optional(),
  operationalData: z.object({
    efficiency: z.number().optional(),
    incidentRate: z.number().optional(),
    complianceRate: z.number().optional()
  }).optional()
});

// 서비스 인스턴스
let streamProcessor: StreamProcessor;
let riskAnalyzer: RiskAnalyzer;
let alertManager: AlertManager;
let blockchainManager: BlockchainManager;

// 서비스 초기화
function initializeServices() {
  streamProcessor = StreamProcessor.getInstance();
  riskAnalyzer = RiskAnalyzer.getInstance();
  alertManager = AlertManager.getInstance();
  blockchainManager = BlockchainManager.getInstance();
}

/**
 * 실시간 이벤트 수집 엔드포인트
 * POST /api/events
 */
dataRoutes.post('/events', async (c) => {
  try {
    const body = await c.req.json();
    const validationResult = EventDataSchema.safeParse(body);

    if (!validationResult.success) {
      return c.json({ 
        error: '유효하지 않은 데이터 형식',
        details: validationResult.error.errors 
      }, 400);
    }

    const eventData = validationResult.data;
    
    // 이벤트 처리
    const processedEvent = await streamProcessor.processEvent(eventData);
    
    // 리스크 분석
    const riskProfile = await riskAnalyzer.generateRiskProfile(
      eventData.stakeholderType,
      [processedEvent],
      undefined,
      undefined
    );

    // 블록체인에 기록
    const blockchainRecord = await blockchainManager.recordDataIntegrity(
      'event',
      processedEvent,
      'stream_processor'
    );

    // 경보 체크
    const alerts = await Promise.all([
      alertManager.checkRiskAlerts(riskProfile),
      alertManager.checkAnomalyAlerts(processedEvent.anomalies),
      alertManager.checkSentimentAlerts([processedEvent])
    ]);

    return c.json({
      success: true,
      eventId: processedEvent.id,
      riskScore: riskProfile.overallScore,
      alerts: alerts.flat(),
      blockchainRecord: blockchainRecord.index,
      processingTime: Date.now() - new Date(eventData.timestamp).getTime()
    });

  } catch (error) {
    console.error('이벤트 처리 오류:', error);
    return c.json({ 
      error: '이벤트 처리 중 오류가 발생했습니다',
      message: error.message 
    }, 500);
  }
});

/**
 * 대량 이벤트 수집 (배치 처리)
 * POST /api/events/batch
 */
dataRoutes.post('/events/batch', async (c) => {
  try {
    const body = await c.req.json();
    const { events } = body;

    if (!Array.isArray(events) || events.length === 0) {
      return c.json({ error: '이벤트 배열이 필요합니다' }, 400);
    }

    // 이벤트 유효성 검증
    const validatedEvents = [];
    for (const event of events) {
      const validationResult = EventDataSchema.safeParse(event);
      if (validationResult.success) {
        validatedEvents.push(validationResult.data);
      }
    }

    // 병렬 처리
    const processingResults = await Promise.allSettled(
      validatedEvents.map(async (eventData) => {
        const processedEvent = await streamProcessor.processEvent(eventData);
        const riskProfile = await riskAnalyzer.generateRiskProfile(
          eventData.stakeholderType,
          [processedEvent]
        );
        
        return {
          eventId: processedEvent.id,
          riskScore: riskProfile.overallScore,
          anomalies: processedEvent.anomalies.length
        };
      })
    );

    const successful = processingResults.filter(r => r.status === 'fulfilled').length;
    const failed = processingResults.filter(r => r.status === 'rejected').length;

    return c.json({
      success: true,
      processed: successful,
      failed,
      total: validatedEvents.length,
      results: processingResults
        .filter(r => r.status === 'fulfilled')
        .map((r: any) => r.value)
    });

  } catch (error) {
    console.error('배치 처리 오류:', error);
    return c.json({ 
      error: '배치 처리 중 오류가 발생했습니다',
      message: error.message 
    }, 500);
  }
});

/**
 * 실시간 스트림 메트릭
 * GET /api/stream/metrics
 */
dataRoutes.get('/stream/metrics', async (c) => {
  try {
    const metrics = streamProcessor.getMetrics();
    const alertStatus = alertManager.getMonitoringStatus();
    
    return c.json({
      metrics,
      alertStatus,
      systemTime: new Date().toISOString(),
      uptime: process.uptime()
    });
  } catch (error) {
    return c.json({ 
      error: '메트릭 조회 중 오류가 발생했습니다',
      message: error.message 
    }, 500);
  }
});

/**
 * 최근 처리된 이벤트 조회
 * GET /api/events/recent
 */
dataRoutes.get('/events/recent', async (c) => {
  try {
    const limit = parseInt(c.req.query('limit') || '50');
    const events = streamProcessor.getProcessedEvents(limit);
    
    return c.json({
      events,
      count: events.length,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    return c.json({ 
      error: '이벤트 조회 중 오류가 발생했습니다',
      message: error.message 
    }, 500);
  }
});

/**
 * 시스템 상태 확인
 * GET /api/health
 */
dataRoutes.get('/health', async (c) => {
  try {
    const streamStatus = streamProcessor.getMetrics();
    const alertStatus = alertManager.getMonitoringStatus();
    
    const isHealthy = 
      streamStatus.totalEvents > 0 && 
      alertStatus.systemHealth !== 'critical';

    return c.json({
      status: isHealthy ? 'healthy' : 'degraded',
      timestamp: new Date().toISOString(),
      services: {
        streamProcessor: streamStatus.totalEvents > 0 ? 'up' : 'down',
        alertManager: alertStatus.systemHealth,
        blockchain: blockchainManager.getChainLength() > 0 ? 'up' : 'down'
      },
      metrics: {
        totalEvents: streamStatus.totalEvents,
        activeAlerts: alertStatus.activeAlerts,
        blockchainRecords: blockchainManager.getChainLength()
      }
    });
  } catch (error) {
    return c.json({ 
      status: 'unhealthy',
      error: error.message,
      timestamp: new Date().toISOString()
    }, 503);
  }
});

/**
 * 배치 처리 시작
 * POST /api/stream/start
 */
dataRoutes.post('/stream/start', async (c) => {
  try {
    await streamProcessor.initialize();
    
    return c.json({
      success: true,
      message: '스트림 처리 시작됨',
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    return c.json({ 
      error: '스트림 시작 중 오류가 발생했습니다',
      message: error.message 
    }, 500);
  }
});

/**
 * 배치 처리 중지
 * POST /api/stream/stop
 */
dataRoutes.post('/stream/stop', async (c) => {
  try {
    streamProcessor.shutdown();
    
    return c.json({
      success: true,
      message: '스트림 처리 중지됨',
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    return c.json({ 
      error: '스트림 중지 중 오류가 발생했습니다',
      message: error.message 
    }, 500);
  }
});

// 서비스 초기화
initializeServices();

export { dataRoutes };