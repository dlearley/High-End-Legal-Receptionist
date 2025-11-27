# LuxeFront Legal Intake API Documentation

## Overview

The LuxeFront Legal Intake API provides intelligent case analysis and practice area detection for legal intake processes. The system uses AI to analyze caller transcripts, classify practice areas, extract structured data, and assess legal risk/urgency.

## Base URL

```
http://localhost:3000
```

## Authentication

Currently no authentication is required (for development). In production, API key authentication should be implemented.

## Practice Areas

The system supports 5 legal practice areas:

- **PI** - Personal Injury (accidents, injuries, medical malpractice)
- **CRIMINAL_DEFENSE** - Criminal Defense (DUI, assault, theft, drug charges)
- **FAMILY_LAW** - Family Law (divorce, custody, child support, adoption)
- **CORPORATE** - Corporate Law (contracts, business disputes, employment, IP)
- **REAL_ESTATE** - Real Estate (property transactions, landlord-tenant, zoning)

## Endpoints

### 1. Analyze Case Intake

**POST** `/intake/analyze`

Analyzes a new case intake and provides comprehensive analysis including practice area detection, risk assessment, and structured data extraction.

#### Request Body

```json
{
  "transcript": "Full transcript of the caller conversation...",
  "callerInfo": {
    "name": "John Doe",
    "phone": "555-123-4567",
    "email": "john@example.com",
    "address": "123 Main St, City, State"
  },
  "caseSummary": "Brief summary of the case"
}
```

#### Response

```json
{
  "success": true,
  "data": {
    "caseId": "uuid-string",
    "practiceArea": "PI",
    "confidenceScore": 0.95,
    "urgencyLevel": "HIGH",
    "riskScore": 65,
    "caseValueEstimate": 75000,
    "followUpQuestions": [
      "Have you received medical treatment for your injuries?",
      "Was the other driver cited in the accident?"
    ],
    "topPracticeAreas": [
      {"area": "PI", "confidence": 0.95},
      {"area": "FAMILY_LAW", "confidence": 0.20},
      {"area": "CORPORATE", "confidence": 0.10}
    ],
    "keyIndicators": ["car accident", "injury", "medical treatment"],
    "riskFactors": ["pre-existing conditions", "liability dispute"],
    "recommendedTimeline": "File claim within 30 days",
    "structuredData": {
      "injuryType": "whiplash, back injury",
      "accidentType": "car accident",
      "medicalTreatment": true,
      "insuranceClaim": false,
      "lostWages": true,
      "opposingParty": "other driver",
      "accidentDate": "2023-11-20"
    }
  },
  "message": "Case intake analysis completed successfully"
}
```

### 2. Get Case Analysis

**GET** `/intake/{caseId}`

Retrieves the complete analysis for a previously processed case.

#### Path Parameters

- `caseId` (string, required): The UUID of the case

#### Response

```json
{
  "success": true,
  "data": {
    "caseId": "uuid-string",
    "callerName": "John Doe",
    "contactInfo": {
      "phone": "555-123-4567",
      "email": "john@example.com",
      "address": "123 Main St, City, State"
    },
    "caseSummary": "Brief summary of the case",
    "transcript": "Full transcript...",
    "practiceArea": "PI",
    "confidenceScore": 0.95,
    "urgencyLevel": "HIGH",
    "riskScore": 65,
    "caseValueEstimate": 75000,
    "practiceSpecificData": {...},
    "createdAt": "2023-11-27T10:30:00.000Z",
    "updatedAt": "2023-11-27T10:30:00.000Z"
  },
  "message": "Case analysis retrieved successfully"
}
```

### 3. Generate Case Summary

**POST** `/intake/{caseId}/summary`

Generates an attorney-ready case summary for the specified case.

#### Path Parameters

- `caseId` (string, required): The UUID of the case

#### Response

```json
{
  "success": true,
  "data": {
    "caseId": "uuid-string",
    "summary": "Comprehensive attorney-ready case summary...",
    "generatedAt": "2023-11-27T10:35:00.000Z"
  },
  "message": "Case summary generated successfully"
}
```

### 4. Update Case with Follow-up Answers

**PUT** `/intake/{caseId}/followup`

Updates a case with answers to follow-up questions and re-runs analysis.

#### Path Parameters

- `caseId` (string, required): The UUID of the case

#### Request Body

```json
{
  "followUpAnswers": {
    "Have you received medical treatment for your injuries?": "Yes, I went to the ER and have been seeing a chiropractor",
    "Was the other driver cited in the accident?": "Yes, they were cited for running a red light"
  }
}
```

#### Response

```json
{
  "success": true,
  "data": {
    "caseId": "uuid-string",
    "updatedFields": ["practice_area", "confidence_score", "urgency_level", "risk_score"],
    "newConfidenceScore": 0.98,
    "newUrgencyLevel": "HIGH",
    "newRiskScore": 60
  },
  "message": "Case updated with follow-up answers successfully"
}
```

### 5. Get Practice Area Schema

**GET** `/intake/schema/{practiceArea}`

Retrieves the data schema for a specific practice area, useful for dynamic form generation.

#### Path Parameters

- `practiceArea` (string, required): One of: PI, CRIMINAL_DEFENSE, FAMILY_LAW, CORPORATE, REAL_ESTATE

#### Response

```json
{
  "success": true,
  "data": {
    "practiceArea": "PI",
    "schema": {
      "type": "object",
      "keys": {
        "injuryType": {"type": "string", "required": true},
        "accidentType": {"type": "string", "required": true},
        "medicalTreatment": {"type": "boolean", "required": true},
        ...
      }
    }
  },
  "message": "Practice area schema retrieved successfully"
}
```

### 6. Health Check

**GET** `/intake/health`

Returns the health status of the API service.

#### Response

```json
{
  "success": true,
  "data": {
    "status": "healthy",
    "timestamp": "2023-11-27T10:30:00.000Z",
    "version": "1.0.0"
  },
  "message": "Service is running normally"
}
```

## Error Responses

All endpoints return consistent error responses:

```json
{
  "success": false,
  "error": "Error message describing the issue",
  "details": "Additional error details (in development mode only)"
}
```

### Common HTTP Status Codes

- `200` - Success
- `201` - Created (for new case analysis)
- `400` - Bad Request (validation errors, missing required fields)
- `404` - Not Found (case not found, invalid practice area)
- `500` - Internal Server Error (API failures, database errors)

## Data Models

### Base Case Fields

- `id` (string, UUID): Unique case identifier
- `callerName` (string): Caller's full name
- `contactInfo` (object): Contact information
- `caseSummary` (string): Brief case summary
- `transcript` (string): Full conversation transcript
- `practiceArea` (string): Detected practice area
- `confidenceScore` (number, 0-1): AI confidence in classification
- `urgencyLevel` (string): EMERGENCY, HIGH, MEDIUM, LOW
- `riskScore` (number, 0-100): Legal risk assessment
- `caseValueEstimate` (number): Estimated case value (if applicable)

### Practice-Specific Fields

#### Personal Injury (PI)
- `injuryType` (string): Type and severity of injuries
- `accidentType` (string): Type of accident (car, slip & fall, etc.)
- `medicalTreatment` (boolean): Medical treatment received
- `insuranceClaim` (boolean): Insurance claim filed
- `lostWages` (boolean): Lost wages from work
- `opposingParty` (string): Responsible party
- `accidentDate` (date): Date of accident

#### Criminal Defense
- `charges` (array): List of criminal charges
- `courtDate` (date): Scheduled court appearance
- `arrested` (boolean): Was arrested
- `bailSet` (boolean): Bail has been set
- `publicDefender` (boolean): Public defender appointed
- `priorRecord` (boolean): Prior criminal record

#### Family Law
- `caseType` (string): DIVORCE, CUSTODY, SUPPORT, ADOPTION, PATERNITY
- `childrenInvolved` (boolean): Minor children involved
- `maritalAssets` (boolean): Marital assets to divide
- `domesticViolence` (boolean): Domestic violence allegations
- `mediation` (boolean): Mediation attempted

#### Corporate
- `businessType` (string): Type of business entity
- `legalIssue` (string): CONTRACT, IP, EMPLOYMENT, COMPLIANCE, MERGER, LITIGATION
- `contractValue` (number): Value of contract in dispute
- `employeesAffected` (number): Number of employees affected
- `regulatoryBody` (string): Regulatory agency involved

#### Real Estate
- `propertyType` (string): Type of property
- `transactionType` (string): PURCHASE, SALE, LEASE, DISPUTE, ZONING
- `propertyValue` (number): Property value
- `closingDate` (date): Scheduled closing date
- `titleIssue` (boolean): Title issues present
- `financing` (boolean): Financing involved

## Usage Examples

### Example 1: Personal Injury Case Analysis

```bash
curl -X POST http://localhost:3000/intake/analyze \
  -H "Content-Type: application/json" \
  -d '{
    "transcript": "I was in a car accident yesterday. A truck ran a red light and hit my car. I have neck pain and went to the ER.",
    "callerInfo": {
      "name": "Jane Smith",
      "phone": "555-123-4567",
      "email": "jane@example.com"
    },
    "caseSummary": "Car accident with neck injury"
  }'
```

### Example 2: Get Case Analysis

```bash
curl -X GET http://localhost:3000/intake/123e4567-e89b-12d3-a456-426614174000
```

### Example 3: Generate Attorney Summary

```bash
curl -X POST http://localhost:3000/intake/123e4567-e89b-12d3-a456-426614174000/summary
```

## Rate Limiting

Currently no rate limiting is implemented. In production, implement appropriate rate limiting based on API usage.

## Integration Guidelines

1. **Error Handling**: Always check the `success` field in responses
2. **Retry Logic**: Implement exponential backoff for 500 errors
3. **Validation**: Validate input data before sending to API
4. **Confidence Scores**: Use confidence scores to determine when follow-up questions are needed
5. **Data Privacy**: Ensure compliance with legal ethics and data protection requirements

## Testing

Use the provided test script to verify system functionality:

```bash
node examples/test-system.js
```

This will test all endpoints with sample data for each practice area.