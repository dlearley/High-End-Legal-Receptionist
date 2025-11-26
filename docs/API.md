# LuxeFront Legal Edition API Documentation

## Overview

The LuxeFront Legal Edition API provides intelligent attorney routing and persistent caller memory management for law firms. The system uses advanced algorithms to match callers with optimal attorneys based on expertise, availability, and case urgency.

## Base URL

```
Production: https://api.luxefront.com/legal
Development: http://localhost:3000
```

## Authentication

Currently, the API does not require authentication. In production, API keys or JWT tokens will be implemented.

## Core Concepts

### Attorney Routing
- **Weighted Scoring**: Practice area match (40%), availability (25%), seniority (20%), VIP status (15%)
- **Performance Target**: <200ms routing decisions
- **Success Rate**: >99% transfer success rate

### Caller Memory
- **Persistent Profiles**: Complete interaction history across all channels
- **Context Enrichment**: Automatic pattern detection and VIP recognition
- **Multi-channel Support**: Voice, SMS, email, chat integration

## API Endpoints

### Health Check

#### GET /health
Check the health status of the API service.

**Response:**
```json
{
  "status": "healthy",
  "timestamp": "2024-01-15T10:30:00.000Z",
  "uptime": 3600.5,
  "version": "1.0.0"
}
```

---

## Routing API

### POST /routing/suggest-attorney
Get optimal attorney recommendation for a case.

**Request Body:**
```json
{
  "callerId": "550e8400-e29b-41d4-a716-446655440000",
  "caseType": "Breach of Contract",
  "practiceArea": "litigation",
  "urgency": "high",
  "description": "Commercial dispute regarding breach of service agreement",
  "preferredAttorneyId": "optional-attorney-uuid",
  "conflictFlags": ["conflict-1", "conflict-2"]
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "recommendedAttorney": {
      "id": "attorney-uuid",
      "name": "John Smith",
      "email": "john.smith@luxefront.com",
      "practiceAreas": ["litigation", "corporate"],
      "seniorityLevel": "senior_partner",
      "currentAvailability": "available"
    },
    "score": 0.87,
    "scoreBreakdown": {
      "practiceAreaMatch": 0.95,
      "availability": 0.90,
      "seniority": 0.85,
      "callerVipStatus": 0.70,
      "total": 0.87
    },
    "rationale": "Selected John Smith (senior_partner) based on: strong expertise in litigation (95% match); excellent availability (90%); established VIP client relationship; current case load: 53% (8/15).",
    "fallbackOptions": [...],
    "escalationRequired": false
  },
  "processingTime": 145,
  "timestamp": "2024-01-15T10:30:00.000Z"
}
```

### POST /routing/transfer
Execute call transfer with AI-generated briefing.

**Request Body:**
```json
{
  "callerId": "caller-uuid",
  "caseId": "case-uuid",
  "routing": {
    "callerId": "caller-uuid",
    "caseType": "Breach of Contract",
    "practiceArea": "litigation",
    "urgency": "high",
    "description": "Case description"
  }
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "transferEvent": {
      "id": "transfer-uuid",
      "callerId": "caller-uuid",
      "toAttorneyId": "attorney-uuid",
      "success": true,
      "transferTime": 150
    },
    "briefing": {
      "callerInfo": {
        "id": "caller-uuid",
        "name": "James Wilson",
        "isVip": true,
        "previousCases": 3,
        "flags": ["high_maintenance"]
      },
      "caseContext": {
        "caseType": "Breach of Contract",
        "practiceArea": "litigation",
        "description": "Commercial dispute...",
        "conflictFlags": [],
        "similarCases": 2
      },
      "urgencyInfo": {
        "level": "high",
        "requiresImmediateAction": true,
        "escalationNeeded": false
      },
      "recommendedActions": [
        "Review contract terms and breach details",
        "Document all communications",
        "Consider settlement options"
      ],
      "transferRationale": "Selected based on expertise and availability"
    },
    "transferTime": 150
  }
}
```

### GET /routing/statistics
Get routing performance metrics.

**Query Parameters:**
- `startTime` (required): ISO 8601 start timestamp
- `endTime` (required): ISO 8601 end timestamp

**Response:**
```json
{
  "success": true,
  "data": {
    "totalTransfers": 1250,
    "successfulTransfers": 1238,
    "successRate": 0.99,
    "averageTransferTime": 150,
    "transfersByUrgency": {
      "emergency": 45,
      "high": 280,
      "medium": 625,
      "low": 300
    },
    "transfersByPracticeArea": {
      "corporate": 350,
      "litigation": 425,
      "real_estate": 200
    }
  }
}
```

---

## Caller API

### GET /caller/{callerId}
Retrieve complete caller profile and history.

**Response:**
```json
{
  "success": true,
  "data": {
    "id": "caller-uuid",
    "firstName": "James",
    "lastName": "Wilson",
    "email": "james.wilson@email.com",
    "phone": "+1-555-1001",
    "isVip": true,
    "caseHistory": [...],
    "interactionTimeline": [...],
    "preferences": {
      "preferredChannel": "phone",
      "preferredContactTime": "09:00-17:00"
    },
    "flags": {
      "isChronicLitigant": false,
      "potentialFraud": false
    }
  }
}
```

### POST /caller/{callerId}/update
Update caller memory graph.

**Request Body:**
```json
{
  "firstName": "Updated Name",
  "isVip": true,
  "preferences": {
    "preferredChannel": "email",
    "language": "es"
  },
  "flags": {
    "highMaintenance": true
  }
}
```

### POST /caller/detect
Detect repeat callers by phone or email.

**Request Body:**
```json
{
  "phone": "+1-555-1001",
  "email": "james.wilson@email.com"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "isRepeatCaller": true,
    "caller": {
      "id": "caller-uuid",
      "firstName": "James",
      "lastName": "Wilson"
    }
  }
}
```

---

## Error Handling

All endpoints return consistent error responses:

```json
{
  "error": "Validation failed",
  "details": ["callerId is required", "practiceArea is invalid"],
  "timestamp": "2024-01-15T10:30:00.000Z"
}
```

### Common HTTP Status Codes
- `200` - Success
- `400` - Bad Request (validation errors)
- `404` - Not Found
- `409` - Conflict (resource already exists)
- `500` - Internal Server Error

---

## Rate Limiting

Currently not implemented, but planned for production:
- Standard endpoints: 100 requests/minute
- High-volume endpoints: 1000 requests/minute

---

## SDKs and Libraries

### JavaScript/TypeScript
```bash
npm install @luxefront/legal-sdk
```

```typescript
import { LuxeFrontLegal } from '@luxefront/legal-sdk';

const client = new LuxeFrontLegal({
  baseURL: 'https://api.luxefront.com/legal',
  apiKey: 'your-api-key'
});

const routing = await client.routing.suggestAttorney({
  callerId: 'caller-uuid',
  practiceArea: 'litigation',
  // ... other parameters
});
```

---

## Webhooks

Coming soon: Real-time notifications for:
- Call transfer events
- Queue status changes
- Attorney availability updates

---

## Support

- **Documentation**: https://docs.luxefront.com/legal
- **Support Email**: support@luxefront.com
- **Status Page**: https://status.luxefront.com
- **GitHub Issues**: https://github.com/luxefront/legal/issues