const Joi = require('joi');

// Base case intake schema
const baseCaseSchema = {
  id: Joi.string().uuid(),
  callerName: Joi.string().required(),
  contactInfo: Joi.object({
    phone: Joi.string().required(),
    email: Joi.string().email().optional(),
    address: Joi.string().optional()
  }).required(),
  caseSummary: Joi.string().required(),
  transcript: Joi.string().required(),
  practiceArea: Joi.string().valid('PI', 'CRIMINAL_DEFENSE', 'FAMILY_LAW', 'CORPORATE', 'REAL_ESTATE').required(),
  confidenceScore: Joi.number().min(0).max(1).required(),
  urgencyLevel: Joi.string().valid('EMERGENCY', 'HIGH', 'MEDIUM', 'LOW').required(),
  riskScore: Joi.number().min(0).max(100).required(),
  caseValueEstimate: Joi.number().optional(),
  createdAt: Joi.date().default(Date.now),
  updatedAt: Joi.date().default(Date.now)
};

// Personal Injury specific fields
const personalInjurySchema = {
  injuryType: Joi.string().required(),
  accidentType: Joi.string().required(),
  medicalTreatment: Joi.boolean().required(),
  insuranceClaim: Joi.boolean().required(),
  lostWages: Joi.boolean().required(),
  opposingParty: Joi.string().required(),
  accidentDate: Joi.date().required()
};

// Criminal Defense specific fields
const criminalDefenseSchema = {
  charges: Joi.array().items(Joi.string()).required(),
  courtDate: Joi.date().required(),
  arrested: Joi.boolean().required(),
  bailSet: Joi.boolean().required(),
  publicDefender: Joi.boolean().required(),
  priorRecord: Joi.boolean().required()
};

// Family Law specific fields
const familyLawSchema = {
  caseType: Joi.string().valid('DIVORCE', 'CUSTODY', 'SUPPORT', 'ADOPTION', 'PATERNITY').required(),
  childrenInvolved: Joi.boolean().required(),
  maritalAssets: Joi.boolean().required(),
  domesticViolence: Joi.boolean().required(),
  mediation: Joi.boolean().required()
};

// Corporate Law specific fields
const corporateSchema = {
  businessType: Joi.string().required(),
  legalIssue: Joi.string().valid('CONTRACT', 'INTELLECTUAL_PROPERTY', 'EMPLOYMENT', 'COMPLIANCE', 'MERGER', 'LITIGATION').required(),
  contractValue: Joi.number().optional(),
  employeesAffected: Joi.number().optional(),
  regulatoryBody: Joi.string().optional()
};

// Real Estate specific fields
const realEstateSchema = {
  propertyType: Joi.string().required(),
  transactionType: Joi.string().valid('PURCHASE', 'SALE', 'LEASE', 'DISPUTE', 'ZONING').required(),
  propertyValue: Joi.number().required(),
  closingDate: Joi.date().optional(),
  titleIssue: Joi.boolean().required(),
  financing: Joi.boolean().required()
};

// Complete schemas for each practice area
const schemas = {
  PI: Joi.object({ ...baseCaseSchema, ...personalInjurySchema }),
  CRIMINAL_DEFENSE: Joi.object({ ...baseCaseSchema, ...criminalDefenseSchema }),
  FAMILY_LAW: Joi.object({ ...baseCaseSchema, ...familyLawSchema }),
  CORPORATE: Joi.object({ ...baseCaseSchema, ...corporateSchema }),
  REAL_ESTATE: Joi.object({ ...baseCaseSchema, ...realEstateSchema })
};

module.exports = {
  baseCaseSchema,
  personalInjurySchema,
  criminalDefenseSchema,
  familyLawSchema,
  corporateSchema,
  realEstateSchema,
  schemas
};