// 타입 정의
export interface EventData {
  id: string;
  content: string;
  source: string;
  timestamp: string;
  stakeholderType: StakeholderType;
  dataType: string;
  metadata?: Record<string, any>;
}

export interface ProcessedEvent {
  id: string;
  originalEvent: EventData;
  processedAt: string;
  sentiment: {
    score: number;
    magnitude: number;
    emotions: string[];
  };
  riskScore: number;
  anomalies: AnomalyResult[];
  enrichedData: Record<string, any>;
}

export interface AnomalyResult {
  type: 'statistical_outlier' | 'frequency_anomaly' | 'pattern_deviation';
  severity: 'low' | 'medium' | 'high';
  description: string;
  confidence: number;
}

export interface StreamMetrics {
  totalEvents: number;
  anomaliesDetected: number;
  averageProcessingTime: number;
  lastProcessedAt: string | null;
}

export interface RiskProfile {
  id: string;
  stakeholderType: StakeholderType;
  overallScore: number;
  riskCategories: Record<RiskCategory, any>;
  trend: 'improving' | 'stable' | 'deteriorating';
  impact: {
    financial: number;
    operational: number;
    reputational: number;
    regulatory: number;
  };
  generatedAt: string;
  recommendations: string[];
  confidence: number;
}

export interface InsuranceProfile {
  id: string;
  customerId: string;
  riskScore: number;
  claimProbability: number;
  premium: {
    basePremium: number;
    riskAdjustedPremium: number;
    finalPremium: number;
    riskMultiplier: number;
    probabilityMultiplier: number;
    monthlyPayment: number;
  };
  eligibility: {
    isEligible: boolean;
    reasons: string[];
    conditions: string[];
  };
  riskFactors: string[];
  recommendations: string[];
  generatedAt: string;
  validityPeriod: string;
  regulatoryCompliance: boolean;
  marketComparison: {
    averageMarketPremium: number;
    competitiveness: 'high' | 'medium' | 'low';
    pricePosition: number;
  };
}

export interface Alert {
  id: string;
  type: AlertType;
  severity: AlertSeverity;
  title: string;
  description: string;
  timestamp: string;
  data?: any;
  source: string;
  acknowledged: boolean;
  acknowledgedBy: string | null;
  acknowledgedAt: string | null;
  autoResolved: boolean;
  resolvedAt: string | null;
}

export interface AlertSubscriber {
  id: string;
  name: string;
  role: 'executive' | 'risk_manager' | 'marketing' | 'insurance_underwriter' | 'analyst';
  preferences: {
    minSeverity?: AlertSeverity;
    channels?: ('email' | 'sms' | 'slack' | 'webhook')[];
    timeWindow?: { start: string; end: string };
  };
}

export interface BlockchainRecord {
  index: number;
  timestamp: string;
  data: any;
  previousHash: string;
  hash: string;
  nonce: number;
  merkleRoot: string;
  validator: string;
  signature: string;
}

export interface DataIntegrity {
  isValid: boolean;
  recordId: string;
  recordHash?: string;
  calculatedHash?: string;
  previousHashValid?: boolean;
  merkleRootValid?: boolean;
  signatureValid?: boolean;
  message: string;
  verificationTime: string;
  details?: {
    hashVerification: boolean;
    chainVerification: boolean;
    merkleVerification: boolean;
    signatureVerification: boolean;
  };
}

export interface AuditLog {
  auditId: string;
  startDate: string;
  endDate: string;
  totalRecords: number;
  integrityScore: number;
  failedRecords: string[];
  recommendations: string[];
  generatedAt: string;
  auditor: string;
  signature: string;
}

export interface DashboardConfig {
  id: string;
  name: string;
  role: 'executive' | 'risk_manager' | 'marketing' | 'insurance' | 'blockchain';
  widgets: Array<{
    id: string;
    type: string;
    title: string;
    position: { x: number; y: number };
    size: { width: number; height: number };
    config?: any;
  }>;
  refreshInterval: number;
  layout: 'grid' | 'list' | 'custom';
  theme: 'light' | 'dark' | 'auto';
}

export interface RealTimeMetrics {
  timestamp: string;
  eventsPerSecond: number;
  activeAlerts: number;
  riskScore: number;
  sentimentTrend: 'up' | 'down' | 'stable';
  processingLatency: number;
  systemHealth: 'healthy' | 'degraded' | 'critical';
}

export interface StakeholderSentiment {
  stakeholderType: StakeholderType;
  averageSentiment: number;
  sentimentTrend: 'improving' | 'stable' | 'deteriorating';
  volume: number;
  keyTopics: string[];
  riskScore: number;
  lastUpdate: string;
}

export type StakeholderType = 'investor' | 'regulator' | 'customer' | 'employee' | 'media' | 'competitor' | 'partner';
export type RiskCategory = 'regulatory' | 'financial' | 'operational' | 'reputational' | 'cyber';
export type AlertType = 'risk_surge' | 'anomaly' | 'threshold' | 'opportunity' | 'system';
export type AlertSeverity = 'low' | 'medium' | 'high' | 'critical';

// Cloudflare 바인딩 타입
export interface CloudflareBindings {
  DB: D1Database;
  KV: KVNamespace;
  R2: R2Bucket;
  JWT_SECRET: string;
  BLOCKCHAIN_SEED: string;
}