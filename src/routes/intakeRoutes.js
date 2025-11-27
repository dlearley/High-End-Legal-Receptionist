const express = require('express');
const IntakeController = require('../controllers/intakeController');

const router = express.Router();
const intakeController = new IntakeController();

// Main intake analysis endpoint
router.post('/analyze', (req, res) => intakeController.analyzeIntake(req, res));

// Get case analysis by ID
router.get('/:caseId', (req, res) => intakeController.getCaseAnalysis(req, res));

// Generate case summary
router.post('/:caseId/summary', (req, res) => intakeController.generateCaseSummary(req, res));

// Update case with follow-up answers
router.put('/:caseId/followup', (req, res) => intakeController.updateWithFollowUp(req, res));

// Get practice area schema (for form generation)
router.get('/schema/:practiceArea', (req, res) => intakeController.getPracticeAreaSchema(req, res));

// Health check endpoint
router.get('/health', (req, res) => intakeController.healthCheck(req, res));

module.exports = router;