const { v4: uuidv4 } = require('uuid');
const AIService = require('./aiService');
const Database = require('../models/database');
const { schemas } = require('../models/caseSchema');
const winston = require('winston');

// Configure logger
const logger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.json()
  ),
  transports: [
    new winston.transports.Console(),
    new winston.transports.File({ filename: 'logs/error.log', level: 'error' }),
    new winston.transports.File({ filename: 'logs/combined.log' })
  ]
});

class IntakeService {
  constructor() {
    this.aiService = new AIService();
    this.database = new Database();
  }

  async initialize() {
    await this.database.connect();
  }

  async analyzeIntake(transcript, callerInfo, caseSummary) {
    const caseId = uuidv4();
    
    try {
      logger.info(`Starting intake analysis for case ${caseId}`);

      // Step 1: Detect practice area
      logger.info('Detecting practice area...');
      const practiceAreaDetection = await this.aiService.detectPracticeArea(transcript, caseSummary);
      
      // Step 2: Extract structured data based on detected practice area
      logger.info(`Extracting structured data for ${practiceAreaDetection.primaryPracticeArea}...`);
      const structuredData = await this.aiService.extractStructuredData(
        transcript, 
        practiceAreaDetection.primaryPracticeArea
      );

      // Step 3: Assess risk and urgency
      logger.info('Assessing risk and urgency...');
      const riskAssessment = await this.aiService.assessRiskAndUrgency(
        transcript,
        practiceAreaDetection.primaryPracticeArea,
        structuredData
      );

      // Step 4: Generate follow-up questions if needed
      logger.info('Generating follow-up questions...');
      const followUpQuestions = await this.aiService.generateFollowUpQuestions(
        transcript,
        practiceAreaDetection.primaryPracticeArea,
        structuredData,
        practiceAreaDetection.confidenceScore
      );

      // Step 5: Create complete case record
      const caseRecord = {
        id: caseId,
        callerName: callerInfo.name,
        contactInfo: {
          phone: callerInfo.phone,
          email: callerInfo.email || null,
          address: callerInfo.address || null
        },
        caseSummary,
        transcript,
        practiceArea: practiceAreaDetection.primaryPracticeArea,
        confidenceScore: practiceAreaDetection.confidenceScore,
        urgencyLevel: riskAssessment.urgencyLevel,
        riskScore: riskAssessment.riskScore,
        caseValueEstimate: riskAssessment.caseValueEstimate || null,
        practiceSpecificData: structuredData,
        followUpQuestions,
        topPracticeAreas: practiceAreaDetection.topThreeAreas,
        keyIndicators: practiceAreaDetection.keyIndicators,
        riskFactors: riskAssessment.keyRiskFactors,
        recommendedTimeline: riskAssessment.recommendedTimeline
      };

      // Step 6: Validate case data
      logger.info('Validating case data...');
      const validation = this.validateCaseData(caseRecord);
      if (!validation.isValid) {
        logger.warn(`Case validation failed: ${validation.errors.join(', ')}`);
        throw new Error(`Case validation failed: ${validation.errors.join(', ')}`);
      }

      // Step 7: Save to database
      logger.info('Saving case to database...');
      await this.database.insertCase(caseRecord);

      // Step 8: Log analysis
      await this.database.logAnalysis(
        caseId,
        'COMPLETE_ANALYSIS',
        JSON.stringify(caseRecord),
        practiceAreaDetection.confidenceScore
      );

      logger.info(`Intake analysis completed for case ${caseId}`);

      return {
        caseId,
        practiceArea: practiceAreaDetection.primaryPracticeArea,
        confidenceScore: practiceAreaDetection.confidenceScore,
        urgencyLevel: riskAssessment.urgencyLevel,
        riskScore: riskAssessment.riskScore,
        caseValueEstimate: riskAssessment.caseValueEstimate,
        followUpQuestions,
        topPracticeAreas: practiceAreaDetection.topThreeAreas,
        keyIndicators: practiceAreaDetection.keyIndicators,
        riskFactors: riskAssessment.keyRiskFactors,
        recommendedTimeline: riskAssessment.recommendedTimeline,
        structuredData
      };

    } catch (error) {
      logger.error(`Error in intake analysis for case ${caseId}:`, error);
      throw error;
    }
  }

  async getCaseAnalysis(caseId) {
    try {
      logger.info(`Retrieving case analysis for ${caseId}`);
      
      const caseRecord = await this.database.getCase(caseId);
      if (!caseRecord) {
        throw new Error('Case not found');
      }

      return {
        caseId: caseRecord.id,
        callerName: caseRecord.caller_name,
        contactInfo: caseRecord.contact_info,
        caseSummary: caseRecord.case_summary,
        transcript: caseRecord.transcript,
        practiceArea: caseRecord.practice_area,
        confidenceScore: caseRecord.confidence_score,
        urgencyLevel: caseRecord.urgency_level,
        riskScore: caseRecord.risk_score,
        caseValueEstimate: caseRecord.case_value_estimate,
        practiceSpecificData: caseRecord.practice_specific_data,
        createdAt: caseRecord.created_at,
        updatedAt: caseRecord.updated_at
      };

    } catch (error) {
      logger.error(`Error retrieving case analysis for ${caseId}:`, error);
      throw error;
    }
  }

  async generateCaseSummary(caseId) {
    try {
      logger.info(`Generating case summary for ${caseId}`);
      
      const caseRecord = await this.database.getCase(caseId);
      if (!caseRecord) {
        throw new Error('Case not found');
      }

      const riskAssessment = {
        urgencyLevel: caseRecord.urgency_level,
        riskScore: caseRecord.risk_score,
        caseValueEstimate: caseRecord.case_value_estimate,
        keyRiskFactors: caseRecord.practice_specific_data.riskFactors || []
      };

      const summary = await this.aiService.generateCaseSummary(
        caseId,
        caseRecord.practice_area,
        caseRecord.practice_specific_data,
        riskAssessment
      );

      // Log summary generation
      await this.database.logAnalysis(
        caseId,
        'CASE_SUMMARY',
        summary,
        1.0
      );

      logger.info(`Case summary generated for ${caseId}`);

      return {
        caseId,
        summary,
        generatedAt: new Date().toISOString()
      };

    } catch (error) {
      logger.error(`Error generating case summary for ${caseId}:`, error);
      throw error;
    }
  }

  async updateCaseWithFollowUp(caseId, followUpAnswers) {
    try {
      logger.info(`Updating case ${caseId} with follow-up answers`);
      
      const caseRecord = await this.database.getCase(caseId);
      if (!caseRecord) {
        throw new Error('Case not found');
      }

      // Re-analyze with additional information
      const updatedTranscript = `${caseRecord.transcript}\n\nFollow-up Answers:\n${JSON.stringify(followUpAnswers, null, 2)}`;
      
      // Re-run analysis with updated information
      const practiceAreaDetection = await this.aiService.detectPracticeArea(updatedTranscript, caseRecord.case_summary);
      const structuredData = await this.aiService.extractStructuredData(updatedTranscript, practiceAreaDetection.primaryPracticeArea);
      const riskAssessment = await this.aiService.assessRiskAndUrgency(updatedTranscript, practiceAreaDetection.primaryPracticeArea, structuredData);

      const updateData = {
        practice_area: practiceAreaDetection.primaryPracticeArea,
        confidence_score: practiceAreaDetection.confidenceScore,
        urgency_level: riskAssessment.urgencyLevel,
        risk_score: riskAssessment.riskScore,
        case_value_estimate: riskAssessment.caseValueEstimate,
        practice_specific_data: structuredData,
        transcript: updatedTranscript
      };

      await this.database.updateCase(caseId, updateData);

      logger.info(`Case ${caseId} updated with follow-up answers`);

      return {
        caseId,
        updatedFields: Object.keys(updateData),
        newConfidenceScore: practiceAreaDetection.confidenceScore,
        newUrgencyLevel: riskAssessment.urgencyLevel,
        newRiskScore: riskAssessment.riskScore
      };

    } catch (error) {
      logger.error(`Error updating case ${caseId} with follow-up answers:`, error);
      throw error;
    }
  }

  validateCaseData(caseRecord) {
    const schema = schemas[caseRecord.practiceArea];
    if (!schema) {
      return {
        isValid: false,
        errors: [`Invalid practice area: ${caseRecord.practiceArea}`]
      };
    }

    const { error, value } = schema.validate(caseRecord, { 
      allowUnknown: true, 
      stripUnknown: false 
    });

    if (error) {
      return {
        isValid: false,
        errors: error.details.map(detail => detail.message)
      };
    }

    return {
      isValid: true,
      errors: []
    };
  }

  async cleanup() {
    if (this.database) {
      this.database.close();
    }
  }
}

module.exports = IntakeService;