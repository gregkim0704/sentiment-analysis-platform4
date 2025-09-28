import { EventData, ProcessedEvent, AnomalyResult, StreamMetrics } from '../types';

export class StreamProcessor {
  private static instance: StreamProcessor;
  private eventBuffer: EventData[] = [];
  private processedEvents: ProcessedEvent[] = [];
  private metrics: StreamMetrics = {
    totalEvents: 0,
    anomaliesDetected: 0,
    averageProcessingTime: 0,
    lastProcessedAt: null
  };
  private readonly BATCH_SIZE = 100;
  private readonly PROCESSING_INTERVAL = 1000; // 1초
  private processingTimer: NodeJS.Timeout | null = null;

  private constructor() {}

  static getInstance(): StreamProcessor {
    if (!StreamProcessor.instance) {
      StreamProcessor.instance = new StreamProcessor();
    }
    return StreamProcessor.instance;
  }

  async initialize(): Promise<void> {
    this.startProcessing();
  }

  private startProcessing(): void {
    this.processingTimer = setInterval(() => {
      this.processBatch();
    }, this.PROCESSING_INTERVAL);
  }

  async processEvent(event: EventData): Promise<ProcessedEvent> {
    const startTime = Date.now();
    
    try {
      // 이벤트 검증
      this.validateEvent(event);
      
      // 이벤트 버퍼에 추가
      this.eventBuffer.push(event);
      
      // 실시간 처리
      const processedEvent = await this.realTimeProcess(event);
      
      // 메트릭 업데이트
      this.updateMetrics(Date.now() - startTime);
      
      return processedEvent;
    } catch (error) {
      console.error('이벤트 처리 오류:', error);
      throw new Error(`이벤트 처리 실패: ${error.message}`);
    }
  }

  private async realTimeProcess(event: EventData): Promise<ProcessedEvent> {
    const processedEvent: ProcessedEvent = {
      id: this.generateEventId(),
      originalEvent: event,
      processedAt: new Date().toISOString(),
      sentiment: await this.analyzeSentiment(event.content),
      riskScore: this.calculateRiskScore(event),
      anomalies: await this.detectAnomalies(event),
      enrichedData: await this.enrichData(event)
    };

    this.processedEvents.push(processedEvent);
    return processedEvent;
  }

  private async processBatch(): Promise<void> {
    if (this.eventBuffer.length === 0) return;

    const batch = this.eventBuffer.splice(0, this.BATCH_SIZE);
    
    try {
      // 병렬 처리
      const results = await Promise.allSettled(
        batch.map(event => this.realTimeProcess(event))
      );

      // 결과 처리
      const successful = results.filter(r => r.status === 'fulfilled').length;
      const failed = results.filter(r => r.status === 'rejected').length;

      console.log(`배치 처리 완료: 성공 ${successful}, 실패 ${failed}`);
    } catch (error) {
      console.error('배치 처리 오류:', error);
    }
  }

  private async analyzeSentiment(content: string): Promise<{
    score: number;
    magnitude: number;
    emotions: string[];
  }> {
    // 한국어 감정 분석 (간단한 구현)
    const positiveWords = ['좋다', '최고', '훌륭하다', '만족', '성공', '성장', '이익', '혁신'];
    const negativeWords = ['나쁘다', '문제', '위험', '실패', '손실', '위기', '부정', '축소'];
    
    let score = 0;
    let magnitude = 0;
    const emotions: string[] = [];

    // 단어 기반 점수 계산
    const words = content.toLowerCase().split(/\s+/);
    
    words.forEach(word => {
      if (positiveWords.some(pw => word.includes(pw))) {
        score += 0.1;
        magnitude += 1;
      }
      if (negativeWords.some(nw => word.includes(nw))) {
        score -= 0.1;
        magnitude += 1;
      }
    });

    // 감정 탐지
    if (score > 0.05) emotions.push('positive', 'optimistic');
    if (score < -0.05) emotions.push('negative', 'concerned');
    if (magnitude > 3) emotions.push('intense');

    return {
      score: Math.max(-1, Math.min(1, score)),
      magnitude: Math.min(10, magnitude),
      emotions: emotions.length > 0 ? emotions : ['neutral']
    };
  }

  private calculateRiskScore(event: EventData): number {
    let score = 0;

    // 소스별 리스크 가중치
    const sourceWeights = {
      'customer_feedback': 0.3,
      'social_media': 0.4,
      'financial_report': 0.8,
      'regulatory_filing': 0.9,
      'internal_audit': 0.7,
      'market_data': 0.5
    };

    // 이해관계자별 리스크 가중치
    const stakeholderWeights = {
      'investor': 0.8,
      'regulator': 0.9,
      'customer': 0.6,
      'employee': 0.4,
      'media': 0.7,
      'competitor': 0.5
    };

    score += (sourceWeights[event.source] || 0.3) * 0.5;
    score += (stakeholderWeights[event.stakeholderType] || 0.3) * 0.3;
    
    // 시간 가중치 (최근 이벤트에 높은 가중치)
    const hoursDiff = (Date.now() - new Date(event.timestamp).getTime()) / (1000 * 60 * 60);
    score += Math.max(0, 0.2 - (hoursDiff * 0.01));

    return Math.min(1, score);
  }

  private async detectAnomalies(event: EventData): Promise<AnomalyResult[]> {
    const anomalies: AnomalyResult[] = [];

    // 이벤트 버퍼에서 유사한 이벤트 찾기
    const similarEvents = this.eventBuffer.filter(e => 
      e.source === event.source && 
      e.stakeholderType === event.stakeholderType &&
      Math.abs(new Date(e.timestamp).getTime() - new Date(event.timestamp).getTime()) < 3600000 // 1시간 이내
    );

    // 통계적 이상치 탐지 (Z-score)
    if (similarEvents.length > 5) {
      const scores = similarEvents.map(e => this.calculateRiskScore(e));
      const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
      const stdDev = Math.sqrt(scores.reduce((sq, n) => sq + Math.pow(n - mean, 2), 0) / scores.length);
      
      const currentScore = this.calculateRiskScore(event);
      const zScore = stdDev > 0 ? (currentScore - mean) / stdDev : 0;

      if (Math.abs(zScore) > 2) {
        anomalies.push({
          type: 'statistical_outlier',
          severity: Math.abs(zScore) > 3 ? 'high' : 'medium',
          description: `통계적 이상치 감지 (Z-score: ${zScore.toFixed(2)})`,
          confidence: Math.min(0.95, Math.abs(zScore) / 5)
        });
      }
    }

    // 빈도 기반 이상치
    if (similarEvents.length > 10) {
      anomalies.push({
        type: 'frequency_anomaly',
        severity: 'medium',
        description: `비정상적은 빈도 감지 (${similarEvents.length}개 유사 이벤트)`,
        confidence: 0.7
      });
    }

    return anomalies;
  }

  private async enrichData(event: EventData): Promise<Record<string, any>> {
    const enriched: Record<string, any> = {};

    // 시간대 기반 인사이트
    const hour = new Date(event.timestamp).getHours();
    enriched.timeOfDay = hour >= 9 && hour <= 18 ? 'business_hours' : 'off_hours';
    
    //季별 패턴
    const month = new Date(event.timestamp).getMonth() + 1;
    enriched.quarter = Math.ceil(month / 3);
    
    // 시장 변동성 지표 (가상 데이터)
    enriched.marketVolatility = Math.random() * 0.1 + 0.05;
    
    //競爭社 활동 지표
    enriched.competitorActivity = Math.random() * 0.8 + 0.1;

    return enriched;
  }

  private validateEvent(event: EventData): void {
    if (!event.id || !event.content || !event.source || !event.timestamp) {
      throw new Error('필수 필드 누락');
    }

    if (!event.stakeholderType || !event.dataType) {
      throw new Error('이해관계자 정보 누락');
    }
  }

  private generateEventId(): string {
    return `evt_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  private updateMetrics(processingTime: number): void {
    this.metrics.totalEvents++;
    this.metrics.averageProcessingTime = 
      (this.metrics.averageProcessingTime * (this.metrics.totalEvents - 1) + processingTime) / 
      this.metrics.totalEvents;
    this.metrics.lastProcessedAt = new Date().toISOString();
  }

  getMetrics(): StreamMetrics {
    return { ...this.metrics };
  }

  getProcessedEvents(limit: number = 100): ProcessedEvent[] {
    return this.processedEvents.slice(-limit);
  }

  shutdown(): void {
    if (this.processingTimer) {
      clearInterval(this.processingTimer);
      this.processingTimer = null;
    }
  }
}