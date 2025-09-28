import { Alert, AlertType, AlertSeverity, AlertSubscriber } from '../types';

export class AlertManager {
  private static instance: AlertManager;
  private alerts: Alert[] = [];
  private subscribers: AlertSubscriber[] = [];
  private alertHistory: Alert[] = [];
  private readonly MAX_HISTORY = 10000;

  // 임계값 설정
  private readonly THRESHOLDS = {
    RISK_SCORE_HIGH: 0.7,
    RISK_SCORE_CRITICAL: 0.85,
    ANOMALY_CONFIDENCE: 0.8,
    SENTIMENT_NEGATIVE: -0.5,
    VOLUME_SPIKE: 3.0, // 평균 대비 3배
    CLAIM_PROBABILITY_HIGH: 0.15
  };

  private constructor() {}

  static getInstance(): AlertManager {
    if (!AlertManager.instance) {
      AlertManager.instance = new AlertManager();
    }
    return AlertManager.instance;
  }

  /**
   * 실시간 경보 생성
   */
  async createAlert(
    type: AlertType,
    severity: AlertSeverity,
    title: string,
    description: string,
    data?: any,
    source?: string
  ): Promise<Alert> {
    const alert: Alert = {
      id: this.generateAlertId(),
      type,
      severity,
      title,
      description,
      timestamp: new Date().toISOString(),
      data,
      source: source || 'system',
      acknowledged: false,
      acknowledgedBy: null,
      acknowledgedAt: null,
      autoResolved: false,
      resolvedAt: null
    };

    this.alerts.push(alert);
    this.alertHistory.push(alert);

    // 히스토리 크기 제한
    if (this.alertHistory.length > this.MAX_HISTORY) {
      this.alertHistory = this.alertHistory.slice(-this.MAX_HISTORY);
    }

    // 실시간 구독자에게 알림
    await this.notifySubscribers(alert);

    return alert;
  }

  /**
   * 리스크 기반 자동 경보 생성
   */
  async checkRiskAlerts(riskData: any): Promise<Alert[]> {
    const alerts: Alert[] = [];

    // 1. 전체 리스크 점수 기반 경보
    if (riskData.overallScore >= this.THRESHOLDS.RISK_SCORE_CRITICAL) {
      alerts.push(await this.createAlert(
        'risk_surge',
        'critical',
        '심각한 리스크 수치 감지',
        `전체 리스크 점수가 ${riskData.overallScore.toFixed(2)}로 임계치를 초과했습니다.`,
        riskData,
        'risk_analyzer'
      ));
    } else if (riskData.overallScore >= this.THRESHOLDS.RISK_SCORE_HIGH) {
      alerts.push(await this.createAlert(
        'risk_surge',
        'high',
        '높은 리스크 수치 경고',
        `전체 리스크 점수가 ${riskData.overallScore.toFixed(2)}로 높은 수준입니다.`,
        riskData,
        'risk_analyzer'
      ));
    }

    // 2. 카테고리별 리스크 경보
    if (riskData.riskCategories) {
      Object.entries(riskData.riskCategories).forEach(([category, data]: [string, any]) => {
        if (data.score >= this.THRESHOLDS.RISK_SCORE_HIGH) {
          alerts.push(this.createAlert(
            'risk_surge',
            data.score >= 0.8 ? 'critical' : 'high',
            `${this.getCategoryDisplayName(category)} 리스크 경고`,
            `${this.getCategoryDisplayName(category)} 리스크가 높은 수준입니다.`,
            data,
            'risk_analyzer'
          ));
        }
      });
    }

    return alerts;
  }

  /**
   * 이상치 기반 경보 생성
   */
  async checkAnomalyAlerts(anomalyData: any[]): Promise<Alert[]> {
    const alerts: Alert[] = [];

    anomalyData.forEach(anomaly => {
      if (anomaly.confidence >= this.THRESHOLDS.ANOMALY_CONFIDENCE) {
        alerts.push(this.createAlert(
          'anomaly',
          anomaly.severity === 'high' ? 'high' : 'medium',
          '이상치 패턴 감지',
          `${anomaly.type} 유형의 이상치가 감지되었습니다.`,
          anomaly,
          'stream_processor'
        ));
      }
    });

    return alerts;
  }

  /**
   * 감정 분석 기반 경보
   */
  async checkSentimentAlerts(sentimentData: any[]): Promise<Alert[]> {
    const alerts: Alert[] = [];

    sentimentData.forEach(data => {
      if (data.sentiment?.score <= this.THRESHOLDS.SENTIMENT_NEGATIVE) {
        alerts.push(this.createAlert(
          'threshold',
          'medium',
          '부정적 감정 급증',
          `감정 점수가 ${data.sentiment.score.toFixed(2)}로 낮은 수준입니다.`,
          data,
          'sentiment_analyzer'
        ));
      }
    });

    return alerts;
  }

  /**
   * 거래량 기반 경보
   */
  async checkVolumeAlerts(currentVolume: number, historicalAverage: number): Promise<Alert[]> {
    const alerts: Alert[] = [];
    const ratio = currentVolume / Math.max(1, historicalAverage);

    if (ratio >= this.THRESHOLDS.VOLUME_SPIKE) {
      alerts.push(await this.createAlert(
        'threshold',
        'high',
        '거래량 급증 경보',
        `현재 거래량이 평균 대비 ${ratio.toFixed(1)}배로 급증했습니다.`,
        { currentVolume, historicalAverage, ratio },
        'volume_monitor'
      ));
    }

    return alerts;
  }

  /**
   * 보험 클레임 경보
   */
  async checkInsuranceAlerts(insuranceData: any): Promise<Alert[]> {
    const alerts: Alert[] = [];

    // 클레임 확률 경보
    if (insuranceData.claimProbability >= this.THRESHOLDS.CLAIM_PROBABILITY_HIGH) {
      alerts.push(await this.createAlert(
        'risk_surge',
        'high',
        '높은 클레임 확률 경보',
        `예상 클레임 확률이 ${(insuranceData.claimProbability * 100).toFixed(1)}%로 높습니다.`,
        insuranceData,
        'insurance_analyzer'
      ));
    }

    // 프리미엄 급등 경보
    if (insuranceData.premium?.riskMultiplier > 1.5) {
      alerts.push(await this.createAlert(
        'threshold',
        'medium',
        '보험료 급등 경보',
        `리스크 조정계수가 ${insuranceData.premium.riskMultiplier.toFixed(2)}로 높습니다.`,
        insuranceData.premium,
        'insurance_analyzer'
      ));
    }

    return alerts;
  }

  /**
   * 기회 탐지 경보
   */
  async checkOpportunityAlerts(opportunityData: any): Promise<Alert[]> {
    const alerts: Alert[] = [];

    if (opportunityData.confidence >= 0.7 && opportunityData.impact >= 0.5) {
      alerts.push(await this.createAlert(
        'opportunity',
        'medium',
        '비즈니스 기회 감지',
        opportunityData.description || '새로운 비즈니스 기회가 탐지되었습니다.',
        opportunityData,
        'opportunity_detector'
      ));
    }

    return alerts;
  }

  /**
   * 실시간 구독자 알림
   */
  private async notifySubscribers(alert: Alert): Promise<void> {
    this.subscribers.forEach(async subscriber => {
      try {
        if (this.shouldNotifySubscriber(subscriber, alert)) {
          await this.sendNotification(subscriber, alert);
        }
      } catch (error) {
        console.error('구독자 알림 실패:', error);
      }
    });
  }

  /**
   * 구독자별 알림 결정
   */
  private shouldNotifySubscriber(subscriber: AlertSubscriber, alert: Alert): boolean {
    // 역할별 알림 필터링
    if (subscriber.role === 'executive' && alert.severity !== 'critical') {
      return false;
    }

    if (subscriber.role === 'risk_manager' && 
        !['risk_surge', 'anomaly', 'threshold'].includes(alert.type)) {
      false;
    }

    if (subscriber.role === 'insurance_underwriter' && alert.source !== 'insurance_analyzer') {
      return false;
    }

    // 심각도 기반 필터링
    if (subscriber.preferences?.minSeverity && 
        this.getSeverityLevel(alert.severity) < this.getSeverityLevel(subscriber.preferences.minSeverity)) {
      return false;
    }

    return true;
  }

  /**
   * 알림 발송
   */
  private async sendNotification(subscriber: AlertSubscriber, alert: Alert): Promise<void> {
    // 여기서 실제 알림 채널로 발송
    console.log(`[${subscriber.role}] ${subscriber.name}님께 알림 발송: ${alert.title}`);
    
    // 실제 구현시 여기에 이메일, SMS, Slack, 웹훅 등 통합
    if (subscriber.preferences?.channels) {
      subscriber.preferences.channels.forEach(channel => {
        switch (channel) {
          case 'email':
            // 이메일 발송 로직
            break;
          case 'sms':
            // SMS 발송 로직
            break;
          case 'slack':
            // Slack 알림 로직
            break;
          case 'webhook':
            // 웹훅 호출 로직
            break;
        }
      });
    }
  }

  /**
   * 경보 확인
   */
  async acknowledgeAlert(alertId: string, userId: string): Promise<Alert | null> {
    const alert = this.alerts.find(a => a.id === alertId);
    
    if (alert) {
      alert.acknowledged = true;
      alert.acknowledgedBy = userId;
      alert.acknowledgedAt = new Date().toISOString();
    }

    return alert || null;
  }

  /**
   * 경보 자동 해결
   */
  async autoResolveAlert(alertId: string): Promise<Alert | null> {
    const alert = this.alerts.find(a => a.id === alertId);
    
    if (alert) {
      alert.autoResolved = true;
      alert.resolvedAt = new Date().toISOString();
    }

    return alert || null;
  }

  /**
   * 구독자 추가
   */
  addSubscriber(subscriber: AlertSubscriber): void {
    this.subscribers.push(subscriber);
  }

  /**
   * 구독자 제거
   */
  removeSubscriber(subscriberId: string): void {
    this.subscribers = this.subscribers.filter(s => s.id !== subscriberId);
  }

  /**
   * 활성 경보 조회
   */
  getActiveAlerts(filters?: {
    type?: AlertType;
    severity?: AlertSeverity;
    source?: string;
    limit?: number;
  }): Alert[] {
    let activeAlerts = this.alerts.filter(a => !a.acknowledged && !a.autoResolved);

    if (filters) {
      if (filters.type) {
        activeAlerts = activeAlerts.filter(a => a.type === filters.type);
      }
      if (filters.severity) {
        activeAlerts = activeAlerts.filter(a => a.severity === filters.severity);
      }
      if (filters.source) {
        activeAlerts = activeAlerts.filter(a => a.source === filters.source);
      }
    }

    const limit = filters?.limit || 100;
    return activeAlerts.slice(-limit);
  }

  /**
   * 경보 통계
   */
  getAlertStats(timeRange: { start: string; end: string }) {
    const startTime = new Date(timeRange.start).getTime();
    const endTime = new Date(timeRange.end).getTime();
    
    const relevantAlerts = this.alertHistory.filter(a => {
      const alertTime = new Date(a.timestamp).getTime();
      return alertTime >= startTime && alertTime <= endTime;
    });

    return {
      total: relevantAlerts.length,
      byType: this.groupBy(relevantAlerts, 'type'),
      bySeverity: this.groupBy(relevantAlerts, 'severity'),
      bySource: this.groupBy(relevantAlerts, 'source'),
      acknowledged: relevantAlerts.filter(a => a.acknowledged).length,
      autoResolved: relevantAlerts.filter(a => a.autoResolved).length,
      averageResponseTime: this.calculateAverageResponseTime(relevantAlerts)
    };
  }

  /**
   * 실시간 모니터링 상태
   */
  getMonitoringStatus(): {
    activeAlerts: number;
    criticalAlerts: number;
    systemHealth: 'healthy' | 'warning' | 'critical';
    lastAlertAt: string | null;
  } {
    const activeAlerts = this.getActiveAlerts();
    const criticalAlerts = activeAlerts.filter(a => a.severity === 'critical').length;
    
    let systemHealth: 'healthy' | 'warning' | 'critical' = 'healthy';
    if (criticalAlerts > 5) {
      systemHealth = 'critical';
    } else if (activeAlerts.length > 20) {
      systemHealth = 'warning';
    }

    const lastAlert = this.alertHistory.length > 0 ? 
      this.alertHistory[this.alertHistory.length - 1].timestamp : null;

    return {
      activeAlerts: activeAlerts.length,
      criticalAlerts,
      systemHealth,
      lastAlertAt: lastAlert
    };
  }

  /**
   * 유틸리티 메서드들
   */
  private generateAlertId(): string {
    return `alert_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  private getSeverityLevel(severity: AlertSeverity): number {
    const levels = { 'low': 1, 'medium': 2, 'high': 3, 'critical': 4 };
    return levels[severity];
  }

  private getCategoryDisplayName(category: string): string {
    const names: Record<string, string> = {
      'regulatory': '규제',
      'financial': '재무',
      'operational': '운영',
      'reputational': '평판',
      'cyber': '사이버'
    };
    return names[category] || category;
  }

  private groupBy(array: any[], key: string): Record<string, number> {
    return array.reduce((groups, item) => {
      const group = item[key] || 'unknown';
      groups[group] = (groups[group] || 0) + 1;
      return groups;
    }, {});
  }

  private calculateAverageResponseTime(alerts: Alert[]): number {
    const acknowledgedAlerts = alerts.filter(a => a.acknowledgedAt);
    if (acknowledgedAlerts.length === 0) return 0;

    const totalTime = acknowledgedAlerts.reduce((sum, alert) => {
      const responseTime = new Date(alert.acknowledgedAt!).getTime() - new Date(alert.timestamp).getTime();
      return sum + responseTime;
    }, 0);

    return Math.round(totalTime / acknowledgedAlerts.length / 1000 / 60); // 분 단위
  }
}