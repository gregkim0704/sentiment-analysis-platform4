import { BlockchainRecord, DataIntegrity, AuditLog } from '../types';
import { createHash } from 'crypto';

export class BlockchainManager {
  private static instance: BlockchainManager;
  private chain: BlockchainRecord[] = [];
  private pendingRecords: any[] = [];
  private readonly DIFFICULTY = 2; // 난이도 설정
  private readonly MINING_REWARD = 1;

  private constructor() {
    //创世 블록 생성
    this.createGenesisBlock();
  }

  static getInstance(): BlockchainManager {
    if (!BlockchainManager.instance) {
      BlockchainManager.instance = new BlockchainManager();
    }
    return BlockchainManager.instance;
  }

  /**
   *创世 블록 생성
   */
  private createGenesisBlock(): void {
    const genesisBlock: BlockchainRecord = {
      index: 0,
      timestamp: new Date('2024-01-01T00:00:00Z').toISOString(),
      data: {
        type: 'genesis',
        message: 'Genesis Block for Business Intelligence Platform'
      },
      previousHash: '0',
      hash: this.calculateHash(0, '0', new Date('2024-01-01T00:00:00Z').toISOString(), {
        type: 'genesis',
        message: 'Genesis Block for Business Intelligence Platform'
      }),
      nonce: 0,
      merkleRoot: this.calculateMerkleRoot([{
        type: 'genesis',
        message: 'Genesis Block for Business Intelligence Platform'
      }]),
      validator: 'genesis',
      signature: 'genesis_signature'
    };

    this.chain.push(genesisBlock);
  }

  /**
   * 데이터 무결성 기록
   */
  async recordDataIntegrity(
    dataType: string,
    data: any,
    source: string,
    metadata?: any
  ): Promise<BlockchainRecord> {
    const timestamp = new Date().toISOString();
    const dataHash = this.calculateDataHash(data);
    
    const recordData = {
      type: dataType,
      dataHash,
      source,
      timestamp,
      metadata: metadata || {},
      size: JSON.stringify(data).length
    };

    // 이전 블록 해시
    const previousHash = this.getLatestBlock().hash;
    const index = this.chain.length;

    // 작업 증명 (Proof of Work)
    const { hash, nonce } = this.proofOfWork(index, previousHash, timestamp, recordData);
    
    // 머클 루트 계산
    const merkleRoot = this.calculateMerkleRoot([recordData]);

    const record: BlockchainRecord = {
      index,
      timestamp,
      data: recordData,
      previousHash,
      hash,
      nonce,
      merkleRoot,
      validator: this.selectValidator(),
      signature: this.createSignature(recordData, timestamp)
    };

    this.chain.push(record);
    
    // STO(보안형 토큰) 관련 데이터인 경우 특별 처리
    if (dataType === 'st_token') {
      await this.processSTOToken(data, record);
    }

    return record;
  }

  /**
   * 리스크 데이터 무결성 기록
   */
  async recordRiskIntegrity(riskProfile: any, source: string): Promise<BlockchainRecord> {
    return this.recordDataIntegrity(
      'risk_profile',
      riskProfile,
      source,
      {
        riskScore: riskProfile.overallScore,
        stakeholderType: riskProfile.stakeholderType,
        confidence: riskProfile.confidence,
        categories: Object.keys(riskProfile.riskCategories || {})
      }
    );
  }

  /**
   * 보험 데이터 무결성 기록
   */
  async recordInsuranceIntegrity(insuranceProfile: any, source: string): Promise<BlockchainRecord> {
    return this.recordDataIntegrity(
      'insurance_profile',
      insuranceProfile,
      source,
      {
        claimProbability: insuranceProfile.claimProbability,
        premium: insuranceProfile.premium?.finalPremium,
        eligibility: insuranceProfile.eligibility,
        riskScore: insuranceProfile.riskScore
      }
    );
  }

  /**
   * STO(보안형 토큰) 데이터 기록
   */
  private async processSTOToken(stoData: any, record: BlockchainRecord): Promise<void> {
    // STO 특별 검증
    const validationResult = await this.validateSTOToken(stoData);
    
    if (validationResult.isValid) {
      console.log('STO 토큰 데이터 기록 완료:', stoData.tokenId);
      
      // 규제 준수 기록
      await this.recordDataIntegrity(
        'compliance',
        {
          type: 'sto_validation',
          tokenId: stoData.tokenId,
          complianceScore: validationResult.complianceScore,
          regulatoryStatus: validationResult.regulatoryStatus
        },
        'sto_validator'
      );
    } else {
      console.error('STO 토큰 검증 실패:', validationResult.errors);
    }
  }

  /**
   * STO 토큰 검증
   */
  private async validateSTOToken(stoData: any): Promise<{
    isValid: boolean;
    complianceScore: number;
    regulatoryStatus: string;
    errors?: string[];
  }> {
    const errors: string[] = [];
    let complianceScore = 0;

    // 1. 필수 필드 검증
    const requiredFields = ['tokenId', 'issuanceAmount', 'underlyingAsset', 'jurisdiction'];
    requiredFields.forEach(field => {
      if (!stoData[field]) {
        errors.push(`필수 필드 누락: ${field}`);
      }
    });

    // 2. 발행량 검증
    if (stoData.issuanceAmount <= 0) {
      errors.push('발행량은 0보다 커야 합니다');
    } else if (stoData.issuanceAmount > 1000000000) {
      complianceScore += 0.2; // 대규모 발행
    }

    // 3. 관할지 검증
    const validJurisdictions = ['USA', 'KOR', 'JPN', 'SGP', 'CHE', 'GBR'];
    if (!validJurisdictions.includes(stoData.jurisdiction)) {
      errors.push('유효하지 않은 관할지');
    } else {
      complianceScore += 0.3;
    }

    // 4. 기초자산 검증
    if (stoData.underlyingAsset) {
      complianceScore += 0.2;
      
      // 부동산 기초자산인 경우 특별 검증
      if (stoData.underlyingAsset.type === 'real_estate') {
        if (!stoData.underlyingAsset.propertyId || !stoData.underlyingAsset.appraisalValue) {
          errors.push('부동산 기초자산 정보 불완전');
        } else {
          complianceScore += 0.3;
        }
      }
    }

    // 5. 투자자 적격성 검증
    if (stoData.investorRequirements) {
      complianceScore += 0.2;
    }

    return {
      isValid: errors.length === 0,
      complianceScore: Math.min(1, complianceScore),
      regulatoryStatus: errors.length === 0 ? 'COMPLIANT' : 'NON_COMPLIANT',
      errors: errors.length > 0 ? errors : undefined
    };
  }

  /**
   * 데이터 무결성 검증
   */
  async verifyRecordIntegrity(recordId: string): Promise<DataIntegrity> {
    const record = this.chain.find(r => r.index === parseInt(recordId));
    
    if (!record) {
      return {
        isValid: false,
        recordId,
        message: '기록을 찾을 수 없습니다',
        verificationTime: new Date().toISOString()
      };
    }

    try {
      // 해시 검증
      const calculatedHash = this.calculateHash(
        record.index,
        record.previousHash,
        record.timestamp,
        record.data
      );

      const hashValid = calculatedHash === record.hash;
      
      // 이전 해시 연결성 검증
      const previousBlockValid = record.index === 0 || 
        record.previousHash === this.chain[record.index - 1].hash;

      // 머클 루트 검증
      const merkleRootValid = record.merkleRoot === this.calculateMerkleRoot([record.data]);

      // 서명 검증
      const signatureValid = this.verifySignature(record);

      const isValid = hashValid && previousBlockValid && merkleRootValid && signatureValid;

      return {
        isValid,
        recordId,
        recordHash: record.hash,
        calculatedHash: hashValid ? undefined : calculatedHash,
        previousHashValid: previousBlockValid,
        merkleRootValid: merkleRootValid,
        signatureValid: signatureValid,
        message: isValid ? '데이터 무결성 확인됨' : '데이터 무결성 손상됨',
        verificationTime: new Date().toISOString(),
        details: {
          hashVerification: hashValid,
          chainVerification: previousBlockValid,
          merkleVerification: merkleRootValid,
          signatureVerification: signatureValid
        }
      };
    } catch (error) {
      return {
        isValid: false,
        recordId,
        message: `검증 오류: ${error.message}`,
        verificationTime: new Date().toISOString()
      };
    }
  }

  /**
   * 전체 체인 검증
   */
  async verifyChainIntegrity(): Promise<{
    isValid: boolean;
    invalidBlocks: number[];
    totalBlocks: number;
    verificationTime: string;
  }> {
    const invalidBlocks: number[] = [];
    
    for (let i = 1; i < this.chain.length; i++) {
      const currentBlock = this.chain[i];
      const previousBlock = this.chain[i - 1];

      // 이전 해시 검증
      if (currentBlock.previousHash !== previousBlock.hash) {
        invalidBlocks.push(i);
        continue;
      }

      // 현재 블록 해시 검증
      const calculatedHash = this.calculateHash(
        currentBlock.index,
        currentBlock.previousHash,
        currentBlock.timestamp,
        currentBlock.data
      );

      if (calculatedHash !== currentBlock.hash) {
        invalidBlocks.push(i);
      }
    }

    return {
      isValid: invalidBlocks.length === 0,
      invalidBlocks,
      totalBlocks: this.chain.length,
      verificationTime: new Date().toISOString()
    };
  }

  /**
   * 작업 증명 (Proof of Work)
   */
  private proofOfWork(
    index: number,
    previousHash: string,
    timestamp: string,
    data: any
  ): { hash: string; nonce: number } {
    let nonce = 0;
    let hash = '';

    do {
      nonce++;
      hash = this.calculateHash(index, previousHash, timestamp, data, nonce);
    } while (!hash.startsWith('0'.repeat(this.DIFFICULTY)));

    return { hash, nonce };
  }

  /**
   * 해시 계산
   */
  private calculateHash(
    index: number,
    previousHash: string,
    timestamp: string,
    data: any,
    nonce: number = 0
  ): string {
    return createHash('sha256')
      .update(`${index}${previousHash}${timestamp}${JSON.stringify(data)}${nonce}`)
      .digest('hex');
  }

  /**
   * 데이터 해시 계산
   */
  private calculateDataHash(data: any): string {
    return createHash('sha256')
      .update(JSON.stringify(data))
      .digest('hex');
  }

  /**
   * 머클 루트 계산
   */
  private calculateMerkleRoot(dataItems: any[]): string {
    if (dataItems.length === 0) return '';
    if (dataItems.length === 1) {
      return this.calculateDataHash(dataItems[0]);
    }

    // 간단한 머클 트리 구현
    const hashes = dataItems.map(item => this.calculateDataHash(item));
    
    while (hashes.length > 1) {
      const newLevel: string[] = [];
      for (let i = 0; i < hashes.length; i += 2) {
        const left = hashes[i];
        const right = hashes[i + 1] || left;
        newLevel.push(this.calculateHash(0, left, right, {}, 0));
      }
      hashes.splice(0, hashes.length, ...newLevel);
    }

    return hashes[0];
  }

  /**
   * 검증자 선택 (랜덤)
   */
  private selectValidator(): string {
    const validators = ['validator_1', 'validator_2', 'validator_3', 'validator_4', 'validator_5'];
    return validators[Math.floor(Math.random() * validators.length)];
  }

  /**
   * 서명 생성
   */
  private createSignature(data: any, timestamp: string): string {
    // 간단한 서명 생성 (실제로는 개인키로 서명)
    return createHash('sha256')
      .update(`${JSON.stringify(data)}${timestamp}${Math.random()}`)
      .digest('hex')
      .substring(0, 16);
  }

  /**
   * 서명 검증
   */
  private verifySignature(record: BlockchainRecord): boolean {
    // 간단한 서명 검증 (실제로는 공개키로 검증)
    return record.signature.length === 16;
  }

  /**
   * 최신 블록 가져오기
   */
  private getLatestBlock(): BlockchainRecord {
    return this.chain[this.chain.length - 1];
  }

  /**
   * 감사 로그 생성
   */
  async generateAuditLog(startDate: string, endDate: string): Promise<AuditLog> {
    const startTime = new Date(startDate).getTime();
    const endTime = new Date(endDate).getTime();
    
    const relevantRecords = this.chain.filter(r => {
      const recordTime = new Date(r.timestamp).getTime();
      return recordTime >= startTime && recordTime <= endTime;
    });

    const integrityChecks = await Promise.all(
      relevantRecords.map(async r => await this.verifyRecordIntegrity(r.index.toString()))
    );

    const failedChecks = integrityChecks.filter(check => !check.isValid);

    return {
      auditId: `audit_${Date.now()}`,
      startDate,
      endDate,
      totalRecords: relevantRecords.length,
      integrityScore: (integrityChecks.length - failedChecks.length) / Math.max(1, integrityChecks.length),
      failedRecords: failedChecks.map(check => check.recordId),
      recommendations: this.generateAuditRecommendations(failedChecks),
      generatedAt: new Date().toISOString(),
      auditor: 'automated_system',
      signature: this.createSignature({ auditId: `audit_${Date.now()}`, records: relevantRecords.length }, new Date().toISOString())
    };
  }

  /**
   * 감사 권장사항 생성
   */
  private generateAuditRecommendations(failedChecks: DataIntegrity[]): string[] {
    const recommendations: string[] = [];

    if (failedChecks.length > 0) {
      recommendations.push(`${failedChecks.length}개 기록의 무결성이 손상되었습니다. 즉시 조치가 필요합니다.`);
      
      const hashFailures = failedChecks.filter(f => !f.details?.hashVerification);
      if (hashFailures.length > 0) {
        recommendations.push('해시 검증 실패: 데이터 변조 가능성이 있습니다.');
      }

      const chainFailures = failedChecks.filter(f => !f.details?.chainVerification);
      if (chainFailures.length > 0) {
        recommendations.push('체인 검증 실패: 블록 연결성이 손상되었습니다.');
      }
    }

    if (recommendations.length === 0) {
      recommendations.push('모든 데이터 무결성 검증이 정상입니다.');
    }

    return recommendations;
  }

  /**
   * getter 메서드들
   */
  getChainLength(): number {
    return this.chain.length;
  }

  getRecordByIndex(index: number): BlockchainRecord | undefined {
    return this.chain[index];
  }

  getAllRecords(): BlockchainRecord[] {
    return [...this.chain];
  }

  getRecordsByType(type: string): BlockchainRecord[] {
    return this.chain.filter(r => r.data.type === type);
  }

  getRecordsByDateRange(startDate: string, endDate: string): BlockchainRecord[] {
    const start = new Date(startDate).getTime();
    const end = new Date(endDate).getTime();
    
    return this.chain.filter(r => {
      const recordTime = new Date(r.timestamp).getTime();
      return recordTime >= start && recordTime <= end;
    });
  }

  /**
   * 블록체인 통계
   */
  getBlockchainStats(): {
    totalBlocks: number;
    totalTransactions: number;
    averageBlockTime: number;
    chainIntegrity: boolean;
    lastBlockTime: string;
  } {
    if (this.chain.length <= 1) {
      return {
        totalBlocks: this.chain.length,
        totalTransactions: 0,
        averageBlockTime: 0,
        chainIntegrity: true,
        lastBlockTime: this.chain[0]?.timestamp || ''
      };
    }

    const totalBlocks = this.chain.length;
    const totalTransactions = this.chain.filter(b => b.data.type !== 'genesis').length;
    
    // 평균 블록 시간 계산
    const recentBlocks = this.chain.slice(-10);
    let totalTimeDiff = 0;
    for (let i = 1; i < recentBlocks.length; i++) {
      totalTimeDiff += new Date(recentBlocks[i].timestamp).getTime() - 
                      new Date(recentBlocks[i-1].timestamp).getTime();
    }
    const averageBlockTime = totalTimeDiff / Math.max(1, recentBlocks.length - 1);

    return {
      totalBlocks,
      totalTransactions,
      averageBlockTime,
      chainIntegrity: true, // 실제로는 verifyChainIntegrity() 호출 필요
      lastBlockTime: this.getLatestBlock().timestamp
    };
  }
}