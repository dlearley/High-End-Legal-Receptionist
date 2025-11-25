# LuxeFront Legal Analytics API Documentation

## Overview

The LuxeFront Legal Analytics API provides comprehensive endpoints for accessing legal practice analytics, real-time intelligence, and predictive insights. The API is built on RESTful principles and supports real-time data streaming via WebSockets.

## Base URL

```
Production: https://your-domain.com/api
Development: http://localhost:3000/api
```

## Authentication

The API uses JWT (JSON Web Tokens) for authentication. Include the token in the Authorization header:

```
Authorization: Bearer <your-jwt-token>
```

## Response Format

All API responses follow this structure:

```json
{
  "success": true,
  "data": {},
  "metadata": {
    "generatedAt": "2024-01-20T10:30:00.000Z",
    "filters": {},
    "dataPoints": 100
  }
}
```

Error responses:
```json
{
  "success": false,
  "error": "Error message",
  "code": "ERROR_CODE"
}
```

## Analytics Endpoints

### Conversion Funnel

**GET** `/api/analytics/conversion-funnel`

Retrieve conversion funnel metrics showing the journey from inbound calls to case creation.

**Query Parameters:**
- `startDate` (string, optional): Start date in ISO format
- `endDate` (string, optional): End date in ISO format
- `practiceAreaId` (string, optional): Filter by practice area ID
- `attorneyId` (string, optional): Filter by attorney ID
- `granularity` (string, optional): `hourly`, `daily`, `weekly` (default: `daily`)

**Response:**
```json
{
  "success": true,
  "data": {
    "funnel": {
      "totalCalls": 1245,
      "intakeStarted": 987,
      "intakeQualified": 823,
      "intakeCompleted": 756,
      "attorneyAssigned": 698,
      "caseCreated": 423,
      "caseClosed": 156
    },
    "conversionRates": {
      "callsToIntake": 79.3,
      "intakeToQualified": 83.4,
      "qualifiedToCompleted": 91.9,
      "completedToAssigned": 92.3,
      "assignedToCase": 60.6,
      "caseToClosed": 36.9,
      "overall": 34.0
    },
    "byPracticeArea": [
      {
        "practiceArea": "Personal Injury",
        "practiceAreaId": "uuid",
        "totalCalls": 456,
        "casesCreated": 123,
        "conversionRate": 27.0
      }
    ],
    "timeSeries": [
      {
        "timePeriod": "2024-01-20T00:00:00.000Z",
        "totalCalls": 45,
        "casesCreated": 12,
        "conversionRate": 26.7
      }
    ],
    "trend": "improving"
  }
}
```

### Profitability Heatmap

**GET** `/api/analytics/profitability-heatmap`

Retrieve profitability analytics by practice area with heat mapping.

**Query Parameters:**
- `startDate` (string, optional): Start date in ISO format
- `endDate` (string, optional): End date in ISO format
- `practiceAreaId` (string, optional): Filter by practice area ID
- `includeProjected` (boolean, optional): Include projected data (default: `false`)

**Response:**
```json
{
  "success": true,
  "data": {
    "practiceAreas": [
      {
        "practiceAreaId": "uuid",
        "practiceArea": "Personal Injury",
        "metrics": {
          "totalCases": 45,
          "totalRevenue": 1282500.00,
          "profitability": 385000.00,
          "profitMargin": 30.0,
          "roi": 142.9
        },
        "heatmap": {
          "heatScore": 4.2,
          "heatCategory": "hot",
          "avgWeeklyVolume": 15.5,
          "revenuePerCase": 28500.00,
          "costPerAcquisition": 1200.00
        },
        "acquisition": {
          "totalCalls": 234,
          "convertedCases": 45,
          "conversionRate": 19.2,
          "costPerAcquisition": 1200.00
        }
      }
    ],
    "summary": {
      "totalRevenue": 4124500.00,
      "totalCosts": 2831500.00,
      "totalProfitability": 1293000.00,
      "averageProfitMargin": 31.0
    }
  }
}
```

### Attorney Utilization

**GET** `/api/analytics/attorney-utilization`

Retrieve attorney utilization metrics and performance analytics.

**Query Parameters:**
- `startDate` (string, optional): Start date in ISO format
- `endDate` (string, optional): End date in ISO format
- `practiceAreaId` (string, optional): Filter by practice area ID
- `attorneyId` (string, optional): Filter by attorney ID
- `metric` (string, optional): `all`, `utilization`, `efficiency` (default: `all`)

**Response:**
```json
{
  "success": true,
  "data": {
    "attorneys": [
      {
        "attorneyId": "uuid",
        "name": "Sarah Johnson",
        "email": "sarah.johnson@luxelegal.com",
        "practiceArea": "Personal Injury",
        "practiceAreaId": "uuid",
        "hourlyRate": 350.00,
        "isActive": true,
        "metrics": {
          "totalCases": 8,
          "utilizationRate": 92.5,
          "casesPerMonth": 12.5,
          "revenuePerHour": 425.50,
          "efficiencyScore": 85
        },
        "trends": [
          {
            "weekStart": "2024-01-14T00:00:00.000Z",
            "assignments": 8,
            "casesCompleted": 6
          }
        ]
      }
    ],
    "summary": {
      "totalAttorneys": 5,
      "averageUtilizationRate": 74.1,
      "staffingEfficiency": 78.5
    },
    "byPracticeArea": [
      {
        "practiceArea": "Personal Injury",
        "attorneyCount": 1,
        "averageUtilization": 92.5,
        "totalRevenue": 1282500.00
      }
    ],
    "staffingRecommendations": [
      {
        "type": "overutilization",
        "severity": "high",
        "title": "High Utilization Detected",
        "description": "1 attorney(s) are over 85% utilized",
        "affectedAttorneys": [
          {
            "id": "uuid",
            "name": "Sarah Johnson",
            "utilizationRate": 92.5
          }
        ]
      }
    ]
  }
}
```

### Churn Risk Analysis

**GET** `/api/analytics/churn-risk`

Retrieve churn risk analysis and predictions for caller dropout.

**Query Parameters:**
- `riskThreshold` (number, optional): Minimum risk threshold (default: `0.7`)
- `includeActiveCalls` (boolean, optional): Include currently active calls (default: `false`)
- `limit` (number, optional): Maximum number of results (default: `50`)

**Response:**
```json
{
  "success": true,
  "data": {
    "highRiskCalls": [
      {
        "callId": "call_001",
        "phoneNumber": "+1-555-0123",
        "riskScore": 0.92,
        "sentiment": {
          "score": -0.8,
          "label": "negative",
          "stressLevel": 0.85,
          "urgencyLevel": 0.75
        },
        "emotionalIndicators": {
          "anger": true,
          "fear": false,
          "sadness": false,
          "intensity": 0.8,
          "dominantEmotion": "anger"
        },
        "context": {
          "callStatus": "active",
          "duration": 300,
          "practiceArea": "Personal Injury",
          "caseStatus": "intake"
        },
        "alertLevel": "critical"
      }
    ],
    "summary": {
      "highRiskCount": 3,
      "averageRiskScore": 0.78,
      "criticalAlerts": 1,
      "riskDistribution": {
        "critical": 1,
        "high": 1,
        "medium": 1,
        "low": 0
      }
    },
    "analysis": {
      "patterns": {
        "total_high_risk": 15,
        "avg_risk_score": 0.72,
        "avg_stress_level": 0.68,
        "riskFactors": ["high_churn_risk", "high_stress"]
      },
      "byPracticeArea": [
        {
          "practiceArea": "Personal Injury",
          "callCount": 8,
          "averageRiskScore": 0.85,
          "riskLevel": "high"
        }
      ],
      "insights": [
        {
          "type": "temporal_pattern",
          "title": "Peak Risk Time Identified",
          "description": "Highest churn risk occurs around 14:00",
          "recommendation": "Schedule experienced staff during peak risk hours"
        }
      ]
    }
  }
}
```

## Dashboard Endpoints

### Live Intelligence

**GET** `/api/dashboard/live-intelligence`

Retrieve real-time call stream intelligence and metrics.

**Query Parameters:**
- `includeHistorical` (boolean, optional): Include historical data (default: `false`)
- `timeWindow` (number, optional): Time window in minutes (default: `60`)

**Response:**
```json
{
  "success": true,
  "data": {
    "timestamp": "2024-01-20T10:30:00.000Z",
    "timeWindow": "60 minutes",
    "callStream": {
      "activeCalls": [
        {
          "callId": "call_001",
          "phoneNumber": "+1-555-0123",
          "startTime": "2024-01-20T10:25:00.000Z",
          "duration": 300,
          "status": "active",
          "intakeStatus": "qualified",
          "practiceArea": "Personal Injury",
          "assignedAttorney": "Sarah Johnson",
          "risk": {
            "churnRisk": 0.85,
            "sentiment": "negative"
          }
        }
      ],
      "metrics": {
        "total": 156,
        "incoming": 89,
        "answered": 76,
        "transferred": 12,
        "completed": 45,
        "abandoned": 13,
        "rates": {
          "answer": 85.4,
          "abandonment": 14.6,
          "transfer": 13.5
        }
      }
    },
    "conversion": {
      "funnel": {
        "totalCalls": 156,
        "intakeStarted": 134,
        "casesCreated": 23
      },
      "conversionRates": {
        "overall": 14.7
      }
    },
    "utilization": {
      "totalActiveAttorneys": 5,
      "currentlyBusy": 3,
      "utilizationRate": 60.0
    },
    "sentiment": {
      "totalAnalyses": 45,
      "averageChurnRisk": 0.52,
      "sentimentDistribution": {
        "positive": 35.5,
        "neutral": 42.2,
        "negative": 22.3
      }
    },
    "summary": {
      "activeCalls": 3,
      "callVolume": 156,
      "conversionRate": 14.7,
      "utilizationRate": 60.0,
      "averageChurnRisk": 0.52,
      "criticalAlerts": 1,
      "status": "warning"
    }
  }
}
```

### Real-Time Metrics

**GET** `/api/dashboard/real-time-metrics`

Retrieve real-time performance metrics.

**Query Parameters:**
- `metrics` (string, optional): Comma-separated list of metrics (`all`, `calls`, `conversions`, `utilization`, `revenue`, `sentiment`)
- `refreshInterval` (number, optional): Refresh interval in milliseconds (default: `5000`)

**Response:**
```json
{
  "success": true,
  "data": {
    "timestamp": "2024-01-20T10:30:00.000Z",
    "refreshInterval": 5000,
    "metrics": {
      "calls": {
        "volume": {
          "total": 156,
          "incoming": 89,
          "answered": 76,
          "active": 3
        },
        "rates": {
          "answer": 85.4,
          "abandonment": 14.6
        }
      },
      "conversions": {
        "funnel": {
          "totalCalls": 156,
          "casesCreated": 23
        },
        "conversionRates": {
          "overall": 14.7
        }
      },
      "utilization": {
        "utilization": {
          "rate": 60.0,
          "totalActiveAttorneys": 5
        }
      },
      "revenue": {
        "cases": {
          "newCases": 23,
          "totalRevenue": 575000.00
        }
      },
      "sentiment": {
        "risk": {
          "averageChurnRisk": 0.52,
          "highRiskCalls": 2
        }
      }
    },
    "trends": {
      "calls": {
        "direction": "stable",
        "changePercent": 2.5
      }
    },
    "health": {
      "overall": "healthy",
      "components": {
        "database": "healthy",
        "redis": "healthy",
        "queue": "healthy"
      }
    }
  }
}
```

### Predictive Alerts

**GET** `/api/dashboard/predictive-alerts`

Retrieve predictive alerts and forecasting insights.

**Query Parameters:**
- `alertType` (string, optional): `all`, `staffing`, `churn`, `capacity`, `conversion` (default: `all`)
- `severity` (string, optional): `all`, `critical`, `high`, `medium`, `low` (default: `medium`)
- `timeHorizon` (number, optional): Time horizon in minutes (default: `60`)

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": "staffing_shortage_1642678800000",
      "type": "staffing",
      "severity": "high",
      "title": "Predicted Staffing Shortage",
      "message": "Expected 5 more calls than available capacity in the next 60 minutes",
      "predictedTime": "2024-01-20T11:30:00.000Z",
      "confidence": 0.85,
      "metrics": {
        "predictedVolume": 45,
        "availableCapacity": 40,
        "staffingGap": 5
      },
      "recommendations": [
        "Consider calling in on-call attorneys",
        "Redirect non-urgent calls to callback queue"
      ],
      "estimatedImpact": {
        "revenueImpact": 12500.00,
        "customerImpact": 7.5,
        "operationalImpact": "high"
      }
    }
  ],
  "metadata": {
    "filters": {
      "alertType": "all",
      "severity": "medium",
      "timeHorizon": 60
    },
    "totalAlerts": 3,
    "timestamp": "2024-01-20T10:30:00.000Z"
  }
}
```

## Event Endpoints

### Process Call Event

**POST** `/api/events/call`

Process a call event for analytics tracking.

**Request Body:**
```json
{
  "callId": "call_001",
  "eventType": "incoming",
  "phoneNumber": "+1-555-0123",
  "eventTime": "2024-01-20T10:25:00.000Z",
  "durationSeconds": 300,
  "status": "active",
  "disposition": "answered",
  "metadata": {
    "source": "web",
    "campaign": "google_ads"
  }
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "eventId": "uuid",
    "callId": "call_001",
    "eventType": "incoming",
    "processedAt": "2024-01-20T10:25:05.000Z"
  }
}
```

### Process Intake Event

**POST** `/api/events/intake`

Process an intake event for conversion tracking.

**Request Body:**
```json
{
  "callId": "call_001",
  "eventType": "qualified",
  "eventTime": "2024-01-20T10:30:00.000Z",
  "clientId": "client_uuid",
  "practiceAreaId": "practice_area_uuid",
  "caseTypeId": "case_type_uuid",
  "estimatedValue": 25000.00,
  "notes": "Car accident injury case",
  "metadata": {
    "urgency": "high",
    "complexity": "medium"
  }
}
```

### Process Routing Event

**POST** `/api/events/routing`

Process a routing event for utilization tracking.

**Request Body:**
```json
{
  "callId": "call_001",
  "eventType": "assigned",
  "eventTime": "2024-01-20T10:35:00.000Z",
  "attorneyId": "attorney_uuid",
  "fromQueue": "general",
  "toQueue": "personal_injury",
  "waitTimeSeconds": 120,
  "metadata": {
    "skillMatch": 0.95,
    "priority": "normal"
  }
}
```

### Analyze Sentiment

**POST** `/api/events/sentiment`

Analyze sentiment for a call transcript.

**Request Body:**
```json
{
  "callId": "call_001",
  "transcript": "Hello, I need help with a legal issue. I was involved in a car accident last week...",
  "metadata": {
    "language": "en",
    "quality": "high"
  }
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "callId": "call_001",
    "sentimentScore": -0.3,
    "sentimentLabel": "negative",
    "stressLevel": 0.75,
    "urgencyLevel": 0.60,
    "churnRisk": 0.82,
    "emotionalIndicators": {
      "anger": true,
      "fear": false,
      "sadness": false,
      "intensity": 0.75,
      "dominantEmotion": "anger"
    },
    "keywords": {
      "positive": [],
      "negative": ["accident", "injury"],
      "legal": ["legal", "issue"],
      "emotional": ["need", "help"]
    },
    "analysisTime": "2024-01-20T10:40:00.000Z"
  }
}
```

### Batch Event Processing

**POST** `/api/events/batch`

Process multiple events in a single request.

**Request Body:**
```json
{
  "events": [
    {
      "type": "call",
      "data": {
        "callId": "call_001",
        "eventType": "incoming",
        "phoneNumber": "+1-555-0123",
        "eventTime": "2024-01-20T10:25:00.000Z"
      }
    },
    {
      "type": "intake",
      "data": {
        "callId": "call_001",
        "eventType": "started",
        "eventTime": "2024-01-20T10:26:00.000Z",
        "practiceAreaId": "practice_area_uuid"
      }
    }
  ]
}
```

## WebSocket Events

### Connection

Connect to WebSocket endpoint:
```
ws://localhost:3000/socket.io/
```

### Join Rooms

```javascript
// Join dashboard room for real-time updates
socket.emit('join_dashboard');

// Join analytics room for analytics updates
socket.emit('join_analytics');
```

### Subscribe to Metrics

```javascript
socket.emit('subscribe_metrics', {
  metrics: ['calls', 'conversions', 'utilization'],
  filters: {
    practiceAreaId: 'uuid'
  }
});
```

### Real-time Events

#### Call Events

```javascript
socket.on('call_event', (data) => {
  console.log('New call event:', data);
  // data: { type: 'call_event', data: {...}, timestamp: '...' }
});
```

#### Intake Events

```javascript
socket.on('intake_event', (data) => {
  console.log('New intake event:', data);
});
```

#### Routing Events

```javascript
socket.on('routing_event', (data) => {
  console.log('New routing event:', data);
});
```

#### Case Creation

```javascript
socket.on('case_created', (data) => {
  console.log('New case created:', data);
});
```

#### Critical Alerts

```javascript
socket.on('critical_alerts', (data) => {
  console.log('Critical alerts:', data.alerts);
});
```

#### Metrics Updates

```javascript
socket.on('metrics_update', (data) => {
  console.log('Metrics update:', data);
});
```

## Error Codes

| Code | Description |
|------|-------------|
| `INVALID_REQUEST` | Invalid request parameters |
| `UNAUTHORIZED` | Invalid or missing authentication token |
| `FORBIDDEN` | Insufficient permissions |
| `NOT_FOUND` | Resource not found |
| `VALIDATION_ERROR` | Data validation failed |
| `DATABASE_ERROR` | Database operation failed |
| `RATE_LIMIT_EXCEEDED` | API rate limit exceeded |
| `INTERNAL_ERROR` | Internal server error |

## Rate Limiting

- **Standard endpoints**: 100 requests per minute
- **Analytics endpoints**: 50 requests per minute
- **Event endpoints**: 500 requests per minute
- **WebSocket connections**: 100 concurrent connections

## Pagination

For endpoints returning large datasets, use pagination parameters:

- `page` (number): Page number (default: 1)
- `limit` (number): Items per page (default: 50, max: 1000)
- `sort` (string): Sort field
- `order` (string): Sort direction (`asc`, `desc`)

## Data Retention

- Call events: 365 days
- Sentiment analysis: 180 days
- Performance metrics: 90 days
- Alert data: 30 days

## SDK Examples

### JavaScript/Node.js

```javascript
const axios = require('axios');

// Get conversion funnel
const response = await axios.get('https://your-domain.com/api/analytics/conversion-funnel', {
  headers: {
    'Authorization': 'Bearer your-jwt-token'
  },
  params: {
    startDate: '2024-01-01T00:00:00.000Z',
    endDate: '2024-01-31T23:59:59.999Z',
    granularity: 'daily'
  }
});

console.log(response.data);
```

### Python

```python
import requests

# Get profitability heatmap
response = requests.get(
    'https://your-domain.com/api/analytics/profitability-heatmap',
    headers={
        'Authorization': 'Bearer your-jwt-token'
    },
    params={
        'startDate': '2024-01-01T00:00:00.000Z',
        'endDate': '2024-01-31T23:59:59.999Z'
    }
)

print(response.json())
```

This API documentation provides comprehensive coverage of all available endpoints, parameters, and response formats for integrating with the LuxeFront Legal Analytics system.