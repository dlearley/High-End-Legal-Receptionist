const IntakeService = require('../services/intakeService');
const { schemas } = require('../models/caseSchema');

class IntakeController {
  constructor() {
    this.intakeService = new IntakeService();
    this.initializeService();
  }

  async initializeService() {
    await this.intakeService.initialize();
  }

  async analyzeIntake(req, res) {
    try {
      const { transcript, callerInfo, caseSummary } = req.body;

      // Validate required fields
      if (!transcript || !callerInfo || !caseSummary) {
        return res.status(400).json({
          error: 'Missing required fields: transcript, callerInfo, caseSummary'
        });
      }

      // Validate callerInfo
      if (!callerInfo.name || !callerInfo.phone) {
        return res.status(400).json({
          error: 'Missing required caller information: name, phone'
        });
      }

      const analysis = await this.intakeService.analyzeIntake(transcript, callerInfo, caseSummary);

      res.status(201).json({
        success: true,
        data: analysis,
        message: 'Case intake analysis completed successfully'
      });

    } catch (error) {
      console.error('Error in analyzeIntake controller:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error during intake analysis',
        details: process.env.NODE_ENV === 'development' ? error.message : undefined
      });
    }
  }

  async getCaseAnalysis(req, res) {
    try {
      const { caseId } = req.params;

      if (!caseId) {
        return res.status(400).json({
          error: 'Case ID is required'
        });
      }

      const analysis = await this.intakeService.getCaseAnalysis(caseId);

      if (!analysis) {
        return res.status(404).json({
          error: 'Case not found'
        });
      }

      res.status(200).json({
        success: true,
        data: analysis,
        message: 'Case analysis retrieved successfully'
      });

    } catch (error) {
      console.error('Error in getCaseAnalysis controller:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error retrieving case analysis',
        details: process.env.NODE_ENV === 'development' ? error.message : undefined
      });
    }
  }

  async generateCaseSummary(req, res) {
    try {
      const { caseId } = req.params;

      if (!caseId) {
        return res.status(400).json({
          error: 'Case ID is required'
        });
      }

      const summary = await this.intakeService.generateCaseSummary(caseId);

      res.status(200).json({
        success: true,
        data: summary,
        message: 'Case summary generated successfully'
      });

    } catch (error) {
      console.error('Error in generateCaseSummary controller:', error);
      
      if (error.message === 'Case not found') {
        return res.status(404).json({
          success: false,
          error: 'Case not found'
        });
      }

      res.status(500).json({
        success: false,
        error: 'Internal server error generating case summary',
        details: process.env.NODE_ENV === 'development' ? error.message : undefined
      });
    }
  }

  async updateWithFollowUp(req, res) {
    try {
      const { caseId } = req.params;
      const { followUpAnswers } = req.body;

      if (!caseId) {
        return res.status(400).json({
          error: 'Case ID is required'
        });
      }

      if (!followUpAnswers || typeof followUpAnswers !== 'object') {
        return res.status(400).json({
          error: 'followUpAnswers is required and must be an object'
        });
      }

      const result = await this.intakeService.updateCaseWithFollowUp(caseId, followUpAnswers);

      res.status(200).json({
        success: true,
        data: result,
        message: 'Case updated with follow-up answers successfully'
      });

    } catch (error) {
      console.error('Error in updateWithFollowUp controller:', error);
      
      if (error.message === 'Case not found') {
        return res.status(404).json({
          success: false,
          error: 'Case not found'
        });
      }

      res.status(500).json({
        success: false,
        error: 'Internal server error updating case',
        details: process.env.NODE_ENV === 'development' ? error.message : undefined
      });
    }
  }

  async getPracticeAreaSchema(req, res) {
    try {
      const { practiceArea } = req.params;

      if (!practiceArea) {
        return res.status(400).json({
          error: 'Practice area is required'
        });
      }

      const schema = schemas[practiceArea.toUpperCase()];
      if (!schema) {
        return res.status(404).json({
          error: 'Invalid practice area. Valid areas: PI, CRIMINAL_DEFENSE, FAMILY_LAW, CORPORATE, REAL_ESTATE'
        });
      }

      res.status(200).json({
        success: true,
        data: {
          practiceArea,
          schema: schema.describe()
        },
        message: 'Practice area schema retrieved successfully'
      });

    } catch (error) {
      console.error('Error in getPracticeAreaSchema controller:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error retrieving schema',
        details: process.env.NODE_ENV === 'development' ? error.message : undefined
      });
    }
  }

  async healthCheck(req, res) {
    try {
      // Basic health check - could be expanded to check database connection, API keys, etc.
      res.status(200).json({
        success: true,
        data: {
          status: 'healthy',
          timestamp: new Date().toISOString(),
          version: '1.0.0'
        },
        message: 'Service is running normally'
      });

    } catch (error) {
      console.error('Error in healthCheck controller:', error);
      res.status(500).json({
        success: false,
        error: 'Health check failed'
      });
    }
  }
}

module.exports = IntakeController;