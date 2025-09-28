import { RiskProfile, InsuranceProfile, StakeholderType, RiskCategory } from '../types';

export class RiskAnalyzer {
  private static instance: RiskAnalyzer;
  private riskProfiles: Map<string, RiskProfile> = new Map();
  private insuranceProfiles: Map<string, InsuranceProfile> = new Map();

  private constructor() {}

  static getInstance(): RiskAnalyzer {
    if (!RiskAnalyzer.instance) {
      RiskAnalyzer.instance = new RiskAnalyzer();
    }
    return RiskAnalyzer.instance;
  }

  /**
   * 종합적인 리스크 프로파일 생성
   */
  async generateRiskProfile(
    stakeholderType: StakeholderType,
    sentimentData: any[],
    financialData?: any,
    operationalData?: any
  ): Promise<RiskProfile> {
    const riskCategories = await this.analyzeRiskCategories(
      stakeholderType,
      sentimentData,
      financialData,
      operationalData
    );

    const overallScore = this.calculateOverallRiskScore(riskCategories);
    const trend = this.calculateRiskTrend(sentimentData);
    const impact = this.assessBusinessImpact(riskCategories);

    const profile: RiskProfile = {
      id: this.generateProfileId(),
      stakeholderType,
      overallScore,
      riskCategories,
      trend,
      impact,
      generatedAt: new Date().toISOString(),
      recommendations: this.generateRecommendations(riskCategories),
      confidence: this.calculateConfidence(riskCategories)
    };

    this.riskProfiles.set(profile.id, profile);
    return profile;
  }

  /**
   * 보험 리스크 프로파일 생성 (보험업계 특화)
   */
  async generateInsuranceProfile(
    customerData: {
      age: number;
      gender: string;
      occupation: string;
      healthScore: number;
      claimHistory: number[];
      policyType: string;
      coverageAmount: number;
      riskFactors: string[];
    },
    sentimentData: any[]
  ): Promise<InsuranceProfile> {
    // 1. 기본 리스크 점수 계산
    const baseRiskScore = this.calculateBaseInsuranceRisk(customerData);
    
    // 2. 감정 분석 기반 리스크 조정
    const sentimentAdjustment = this.analyzeInsuranceSentiment(sentimentData);
    
    // 3. 클레임 확률 예측
    const claimProbability = this.predictClaimProbability(customerData);
    
    // 4. 프리미엄 계산
    const premiumCalculation = this.calculatePremium(
      baseRiskScore,
      sentimentAdjustment,
      claimProbability,
      customerData
    );

    // 5. 보험금 지급 적합성 평가
    const eligibility = this.assessEligibility(customerData, claimProbability);

    const profile: InsuranceProfile = {
      id: this.generateProfileId(),
      customerId: `customer_${customerData.age}_${Date.now()}`,
      riskScore: Math.min(1, baseRiskScore + sentimentAdjustment),
      claimProbability,
      premium: premiumCalculation,
      eligibility,
      riskFactors: this.identifyInsuranceRiskFactors(customerData),
      recommendations: this.generateInsuranceRecommendations(customerData, claimProbability),
      generatedAt: new Date().toISOString(),
      validityPeriod: '12_months',
      regulatoryCompliance: this.checkRegulatoryCompliance(customerData),
      marketComparison: await this.compareMarketRates(premiumCalculation.totalPremium)
    };

    this.insuranceProfiles.set(profile.id, profile);
    return profile;
  }

  /**
   * 리스크 카테고리별 분석
   */
  private async analyzeRiskCategories(
    stakeholderType: StakeholderType,
    sentimentData: any[],
    financialData?: any,
    operationalData?: any
  ): Promise<Record<RiskCategory, any>> {
    const categories: Record<RiskCategory, any> = {} as any;

    // 1. 규제 리스크
    categories.regulatory = await this.analyzeRegulatoryRisk(stakeholderType, sentimentData);

    // 2. 재무 리스크
    categories.financial = financialData ? 
      await this.analyzeFinancialRisk(stakeholderType, sentimentData, financialData) :
      { score: 0.3, level: 'low', factors: ['제한적 데이터'] };

    // 3. 운영 리스크
    categories.operational = operationalData ?
      await this.analyzeOperationalRisk(stakeholderType, operationalData) :
      { score: 0.2, level: 'low', factors: ['제한적 데이터'] };

    // 4. 평판 리스크
    categories.reputational = await this.analyzeReputationalRisk(stakeholderType, sentimentData);

    // 5. 사이버 리스크
    categories.cyber = await this.analyzeCyberRisk(stakeholderType, sentimentData);

    return categories;
  }

  /**
   * 규제 리스크 분석
   */
  private async analyzeRegulatoryRisk(stakeholderType: StakeholderType, sentimentData: any[]): Promise<any> {
    const regulatoryKeywords = ['규제', '법률', '준수', '위반', '제재', '금융감독', '보험감독'];
    const recentEvents = sentimentData.filter(d => {
      const daysDiff = (Date.now() - new Date(d.timestamp).getTime()) / (1000 * 60 * 60 * 24);
      return daysDiff <= 30; // 최근 30일
    });

    let score = 0;
    const factors: string[] = [];

    // 규제 관련 언급 빈도
    const regulatoryMentions = recentEvents.filter(e => 
      regulatoryKeywords.some(keyword => e.content?.includes(keyword))
    );

    if (regulatoryMentions.length > 0) {
      score += Math.min(0.4, regulatoryMentions.length * 0.1);
      factors.push(`규제 관련 언급 ${regulatoryMentions.length}건`);
    }

    // 이해관계자 타입별 가중치
    const stakeholderWeights = {
      'regulator': 0.9,
      'investor': 0.6,
      'customer': 0.3,
      'employee': 0.2,
      'media': 0.5,
      'competitor': 0.4
    };

    score += stakeholderWeights[stakeholderType] || 0.3;

    // 긍정/부정 비율 분석
    const negativeRatio = recentEvents.filter(e => e.sentiment?.score < -0.2).length / Math.max(1, recentEvents.length);
    score += negativeRatio * 0.3;

    if (negativeRatio > 0.3) {
      factors.push(`부정적 감정 농도 ${(negativeRatio * 100).toFixed(1)}%`);
    }

    return {
      score: Math.min(1, score),
      level: this.getRiskLevel(score),
      factors,
      regulatoryMentions: regulatoryMentions.length,
      complianceScore: Math.max(0, 1 - score)
    };
  }

  /**
   * 재무 리스크 분석
   */
  private async analyzeFinancialRisk(stakeholderType: StakeholderType, sentimentData: any[], financialData: any): Promise<any> {
    let score = 0;
    const factors: string[] = [];

    // 투자자 감정 분석
    if (stakeholderType === 'investor') {
      const investorSentiment = sentimentData.filter(d => d.stakeholderType === 'investor');
      const avgSentiment = investorSentiment.reduce((sum, d) => sum + (d.sentiment?.score || 0), 0) / Math.max(1, investorSentiment.length);
      
      if (avgSentiment < -0.3) {
        score += 0.4;
        factors.push('투자자 심리 악화');
      }
    }

    // 재무 지표 기반 리스크
    if (financialData) {
      if (financialData.debtRatio > 0.7) {
        score += 0.3;
        factors.push('높은 부채비율');
      }
      
      if (financialData.currentRatio < 1) {
        score += 0.2;
        factors.push('유동성 리스크');
      }

      if (financialData.roe < 0.1) {
        score += 0.2;
        factors.push('낮은 자기자본이익률');
      }
    }

    return {
      score: Math.min(1, score),
      level: this.getRiskLevel(score),
      factors,
      financialHealthScore: Math.max(0, 1 - score)
    };
  }

  /**
   * 운영 리스크 분석
   */
  private async analyzeOperationalRisk(stakeholderType: StakeholderType, operationalData: any): Promise<any> {
    let score = 0;
    const factors: string[] = [];

    // 운영 효율성 지표
    if (operationalData.efficiency < 0.7) {
      score += 0.3;
      factors.push('낮은 운영 효율성');
    }

    if (operationalData.incidentRate > 0.05) {
      score += 0.4;
      factors.push('높은 사고 발생률');
    }

    if (operationalData.complianceRate < 0.9) {
      score += 0.3;
      factors.push('낮은 준수율');
    }

    return {
      score: Math.min(1, score),
      level: this.getRiskLevel(score),
      factors,
      operationalEfficiency: operationalData.efficiency || 0
    };
  }

  /**
   * 평판 리스크 분석
   */
  private async analyzeReputationalRisk(stakeholderType: StakeholderType, sentimentData: any[]): Promise<any> {
    const recentSentiment = sentimentData.filter(d => {
      const daysDiff = (Date.now() - new Date(d.timestamp).getTime()) / (1000 * 60 * 60 * 24);
      return daysDiff <= 7; // 최근 7일
    });

    const avgSentiment = recentSentiment.reduce((sum, d) => sum + (d.sentiment?.score || 0), 0) / Math.max(1, recentSentiment.length);
    
    const negativeRatio = recentSentiment.filter(d => d.sentiment?.score < -0.3).length / Math.max(1, recentSentiment.length);
    
    let score = 0;
    const factors: string[] = [];

    if (avgSentiment < -0.2) {
      score += 0.4;
      factors.push('평균 감정 점수 하락');
    }

    if (negativeRatio > 0.3) {
      score += 0.4;
      factors.push(`부정적 감정 비율 ${(negativeRatio * 100).toFixed(1)}%`);
    }

    // 미디어 노출도
    if (stakeholderType === 'media') {
      score += 0.2;
      factors.push('미디어 관심 증가');
    }

    return {
      score: Math.min(1, score),
      level: this.getRiskLevel(score),
      factors,
      sentimentScore: avgSentiment,
      negativeRatio
    };
  }

  /**
   * 사이버 리스크 분석
   */
  private async analyzeCyberRisk(stakeholderType: StakeholderType, sentimentData: any[]): Promise<any> {
    const cyberKeywords = ['해킹', '정보유출', '보안', '사이버', '랜섬웨어', '데이터', '유출'];
    const recentEvents = sentimentData.filter(d => {
      const daysDiff = (Date.now() - new Date(d.timestamp).getTime()) / (1000 * 60 * 60 * 24);
      return daysDiff <= 30;
    });

    let score = 0;
    const factors: string[] = [];

    // 사이버 관련 언급
    const cyberMentions = recentEvents.filter(e => 
      cyberKeywords.some(keyword => e.content?.includes(keyword))
    );

    if (cyberMentions.length > 0) {
      score += Math.min(0.5, cyberMentions.length * 0.1);
      factors.push(`사이버 보안 관련 언급 ${cyberMentions.length}건`);
    }

    // 기술적 리스크 지표
    score += 0.1; // 기본 사이버 리스크

    return {
      score: Math.min(1, score),
      level: this.getRiskLevel(score),
      factors,
      cyberMentions: cyberMentions.length
    };
  }

  /**
   * 보험 리스크 계산
   */
  private calculateBaseInsuranceRisk(customerData: any): number {
    let score = 0;

    // 연령 기반 리스크
    if (customerData.age < 25 || customerData.age > 65) {
      score += 0.2;
    }

    // 건강 점수
    score += (1 - customerData.healthScore) * 0.3;

    // 직업 리스크
    const highRiskOccupations = ['건설', '제조', '운송', '군인', '소방관'];
    if (highRiskOccupations.some(occ => customerData.occupation.includes(occ))) {
      score += 0.2;
    }

    // 과거 클레임 이력
    const claimHistory = customerData.claimHistory;
    if (claimHistory.length > 0) {
      const avgClaimAmount = claimHistory.reduce((a, b) => a + b, 0) / claimHistory.length;
      score += Math.min(0.3, avgClaimAmount / 1000000); // 100만원당 0.1 증가
    }

    return Math.min(1, score);
  }

  /**
   * 클레임 확률 예측
   */
  private predictClaimProbability(customerData: any): number {
    // 머신러닝 모델 시뮬레이션
    const baseProbability = 0.05; // 기본 5%
    
    // 리스크 요소 가중치
    const ageFactor = customerData.age < 25 ? 0.03 : customerData.age > 65 ? 0.04 : 0.01;
    const healthFactor = (1 - customerData.healthScore) * 0.05;
    const historyFactor = customerData.claimHistory.length * 0.02;
    
    return Math.min(0.5, baseProbability + ageFactor + healthFactor + historyFactor);
  }

  /**
   * 프리미엄 계산
   */
  private calculatePremium(
    baseRiskScore: number,
    sentimentAdjustment: number,
    claimProbability: number,
    customerData: any
  ): any {
    const basePremium = customerData.coverageAmount * 0.01; // 기본 1%
    
    // 리스크 조정계수
    const riskMultiplier = 1 + (baseRiskScore + sentimentAdjustment) * 0.5;
    
    // 클레임 확률 반영
    const probabilityMultiplier = 1 + claimProbability * 2;
    
    // 경쟁력 있는 가격 책정
    const marketAdjustment = 0.9; // 시장 경쟁력을 위한 10% 할인
    
    const totalPremium = basePremium * riskMultiplier * probabilityMultiplier * marketAdjustment;
    
    return {
      basePremium: Math.round(basePremium),
      riskAdjustedPremium: Math.round(basePremium * riskMultiplier),
      finalPremium: Math.round(totalPremium),
      riskMultiplier: parseFloat(riskMultiplier.toFixed(3)),
      probabilityMultiplier: parseFloat(probabilityMultiplier.toFixed(3)),
      monthlyPayment: Math.round(totalPremium / 12)
    };
  }

  /**
   * 리스크 트렌드 계산
   */
  private calculateRiskTrend(sentimentData: any[]): 'improving' | 'stable' | 'deteriorating' {
    const recent = sentimentData.slice(-30); // 최근 30개
    const older = sentimentData.slice(-60, -30); // 그 이전 30개

    if (recent.length === 0 || older.length === 0) return 'stable';

    const recentAvg = recent.reduce((sum, d) => sum + (d.sentiment?.score || 0), 0) / recent.length;
    const olderAvg = older.reduce((sum, d) => sum + (d.sentiment?.score || 0), 0) / older.length;

    const diff = recentAvg - olderAvg;
    
    if (diff > 0.1) return 'improving';
    if (diff < -0.1) return 'deteriorating';
    return 'stable';
  }

  /**
   * 비즈니스 임팩트 평가
   */
  private assessBusinessImpact(riskCategories: Record<RiskCategory, any>): {
    financial: number;
    operational: number;
    reputational: number;
    regulatory: number;
  } {
    return {
      financial: riskCategories.financial?.score || 0,
      operational: riskCategories.operational?.score || 0,
      reputational: riskCategories.reputational?.score || 0,
      regulatory: riskCategories.regulatory?.score || 0
    };
  }

  /**
   * 리스크 레벨 결정
   */
  private getRiskLevel(score: number): 'low' | 'medium' | 'high' | 'critical' {
    if (score >= 0.8) return 'critical';
    if (score >= 0.6) return 'high';
    if (score >= 0.3) return 'medium';
    return 'low';
  }

  /**
   * 권장사항 생성
   */
  private generateRecommendations(riskCategories: Record<RiskCategory, any>): string[] {
    const recommendations: string[] = [];

    Object.entries(riskCategories).forEach(([category, data]: [string, any]) => {
      if (data.score > 0.6) {
        switch (category) {
          case 'regulatory':
            recommendations.push('규제 준수 강화 및 법무 검토 실시');
            break;
          case 'financial':
            recommendations.push('재무 구조 개선 및 비용 최적화');
            break;
          case 'operational':
            recommendations.push('운영 프로세스 개선 및 리스크 관리 강화');
            break;
          case 'reputational':
            recommendations.push('평판 관리 전략 수립 및 고객 소통 강화');
            break;
          case 'cyber':
            recommendations.push('사이버 보안 강화 및 모니터링 체계 구축');
            break;
        }
      }
    });

    return recommendations;
  }

  /**
   신뢰도 계산
   */
  private calculateConfidence(riskCategories: Record<RiskCategory, any>): number {
    const scores = Object.values(riskCategories).map((cat: any) => cat.score || 0);
    const avgScore = scores.reduce((a, b) => a + b, 0) / scores.length;
    return Math.max(0.5, 1 - Math.abs(avgScore - 0.5)); // 중간값에서 멀어질수록 신뢰도 감소
  }

  private generateProfileId(): string {
    return `profile_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  // getter 메서드들
  getRiskProfile(id: string): RiskProfile | undefined {
    return this.riskProfiles.get(id);
  }

  getInsuranceProfile(id: string): InsuranceProfile | undefined {
    return this.insuranceProfiles.get(id);
  }

  getAllRiskProfiles(): RiskProfile[] {
    return Array.from(this.riskProfiles.values());
  }

  getAllInsuranceProfiles(): InsuranceProfile[] {
    return Array.from(this.insuranceProfiles.values());
  }
}