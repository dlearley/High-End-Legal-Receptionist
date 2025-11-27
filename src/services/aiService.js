const OpenAI = require('openai');
require('dotenv').config();

class AIService {
  constructor() {
    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    });
  }

  async detectPracticeArea(transcript, caseSummary) {
    const prompt = `
You are a legal practice area detection expert. Analyze the following case information and determine the most appropriate practice area.

PRACTICE AREAS:
1. PI - Personal Injury (accidents, injuries, medical malpractice, slip and fall, etc.)
2. CRIMINAL_DEFENSE - Criminal Defense (DUI, assault, theft, drug charges, etc.)
3. FAMILY_LAW - Family Law (divorce, custody, child support, adoption, etc.)
4. CORPORATE - Corporate Law (contracts, business disputes, employment, IP, etc.)
5. REAL_ESTATE - Real Estate (property purchase/sale, landlord-tenant, zoning, etc.)

CASE INFORMATION:
Transcript: ${transcript}
Summary: ${caseSummary}

Analyze this case and provide:
1. Primary practice area with confidence score (0-1)
2. Top 3 practice areas with confidence scores
3. Key indicators that led to your decision
4. Follow-up questions needed for clarification (if any)

Respond in JSON format:
{
  "primaryPracticeArea": "PRACTICE_AREA",
  "confidenceScore": 0.95,
  "topThreeAreas": [
    {"area": "PRACTICE_AREA", "confidence": 0.95},
    {"area": "PRACTICE_AREA", "confidence": 0.80},
    {"area": "PRACTICE_AREA", "confidence": 0.60}
  ],
  "keyIndicators": ["indicator1", "indicator2", "indicator3"],
  "followUpQuestions": ["question1", "question2"]
}
`;

    try {
      const response = await this.openai.chat.completions.create({
        model: "gpt-4",
        messages: [
          {
            role: "system",
            content: "You are an expert legal analyst specializing in practice area detection. Always respond with valid JSON."
          },
          {
            role: "user",
            content: prompt
          }
        ],
        temperature: 0.3,
        max_tokens: 1000
      });

      const result = JSON.parse(response.choices[0].message.content);
      return result;
    } catch (error) {
      console.error('Error detecting practice area:', error);
      throw new Error('Failed to detect practice area');
    }
  }

  async extractStructuredData(transcript, practiceArea) {
    const extractionPrompts = {
      PI: `
Extract Personal Injury case details:
- Injury type and severity
- Accident type (car, slip & fall, medical malpractice, etc.)
- Medical treatment received
- Insurance claims filed
- Lost wages
- Opposing party details
- Accident date

Respond in JSON format with these fields.
`,
      CRIMINAL_DEFENSE: `
Extract Criminal Defense case details:
- Specific charges
- Court date
- Was arrested
- Bail set
- Public defender appointed
- Prior criminal record

Respond in JSON format with these fields.
`,
      FAMILY_LAW: `
Extract Family Law case details:
- Case type (divorce, custody, support, adoption, paternity)
- Children involved
- Marital assets to divide
- Domestic violence allegations
- Mediation attempts

Respond in JSON format with these fields.
`,
      CORPORATE: `
Extract Corporate Law case details:
- Business type
- Legal issue category (contract, IP, employment, compliance, merger, litigation)
- Contract value (if applicable)
- Number of employees affected
- Regulatory body involved

Respond in JSON format with these fields.
`,
      REAL_ESTATE: `
Extract Real Estate case details:
- Property type
- Transaction type (purchase, sale, lease, dispute, zoning)
- Property value
- Closing date
- Title issues
- Financing involved

Respond in JSON format with these fields.
`
    };

    const prompt = `
You are a legal data extraction expert. Extract structured information from the following transcript for a ${practiceArea} case.

${extractionPrompts[practiceArea]}

TRANSCRIPT: ${transcript}

Respond only with valid JSON containing the extracted fields.
`;

    try {
      const response = await this.openai.chat.completions.create({
        model: "gpt-4",
        messages: [
          {
            role: "system",
            content: "You are an expert legal data extractor. Always respond with valid JSON containing only the requested fields."
          },
          {
            role: "user",
            content: prompt
          }
        ],
        temperature: 0.2,
        max_tokens: 800
      });

      const result = JSON.parse(response.choices[0].message.content);
      return result;
    } catch (error) {
      console.error('Error extracting structured data:', error);
      throw new Error('Failed to extract structured data');
    }
  }

  async assessRiskAndUrgency(transcript, practiceArea, structuredData) {
    const prompt = `
You are a legal risk assessment expert. Analyze the following case details and assess:

1. Urgency Level (EMERGENCY, HIGH, MEDIUM, LOW)
2. Risk Score (0-100)
3. Case Value Estimate (if applicable)
4. Key risk factors
5. Recommended action timeline

CASE DETAILS:
Practice Area: ${practiceArea}
Transcript: ${transcript}
Structured Data: ${JSON.stringify(structuredData, null, 2)}

ASSESSMENT CRITERIA:
URGENCY:
- EMERGENCY: Immediate legal action required (arrest, emergency filing, statute of limitations imminent)
- HIGH: Action needed within days (court dates, filing deadlines)
- MEDIUM: Action needed within weeks
- LOW: Action needed within months

RISK SCORE (0-100):
- 0-20: Very low risk, high success probability
- 21-40: Low risk, good success probability  
- 41-60: Moderate risk, mixed outcome probability
- 61-80: High risk, challenging case
- 81-100: Very high risk, low success probability

Respond in JSON format:
{
  "urgencyLevel": "URGENCY_LEVEL",
  "riskScore": 65,
  "caseValueEstimate": 50000,
  "keyRiskFactors": ["factor1", "factor2", "factor3"],
  "recommendedTimeline": "timeline recommendation",
  "confidenceScore": 0.85
}
`;

    try {
      const response = await this.openai.chat.completions.create({
        model: "gpt-4",
        messages: [
          {
            role: "system",
            content: "You are an expert legal risk assessor. Always respond with valid JSON."
          },
          {
            role: "user",
            content: prompt
          }
        ],
        temperature: 0.3,
        max_tokens: 600
      });

      const result = JSON.parse(response.choices[0].message.content);
      return result;
    } catch (error) {
      console.error('Error assessing risk and urgency:', error);
      throw new Error('Failed to assess risk and urgency');
    }
  }

  async generateCaseSummary(caseId, practiceArea, structuredData, riskAssessment) {
    const prompt = `
You are a legal case summarization expert. Generate an attorney-ready case summary that is:

- Professional and concise
- Actionable
- Well-structured
- Includes all critical information

CASE DETAILS:
Case ID: ${caseId}
Practice Area: ${practiceArea}
Structured Data: ${JSON.stringify(structuredData, null, 2)}
Risk Assessment: ${JSON.stringify(riskAssessment, null, 2)}

Generate a comprehensive case summary including:
1. Case Overview
2. Key Facts
3. Legal Issues
4. Risk Assessment
5. Recommended Actions
6. Timeline Considerations

Format the summary for attorney review with clear sections and bullet points where appropriate.
`;

    try {
      const response = await this.openai.chat.completions.create({
        model: "gpt-4",
        messages: [
          {
            role: "system",
            content: "You are an expert legal writer specializing in case summaries for attorneys. Write professionally and concisely."
          },
          {
            role: "user",
            content: prompt
          }
        ],
        temperature: 0.4,
        max_tokens: 1200
      });

      return response.choices[0].message.content;
    } catch (error) {
      console.error('Error generating case summary:', error);
      throw new Error('Failed to generate case summary');
    }
  }

  async generateFollowUpQuestions(transcript, practiceArea, structuredData, confidenceScore) {
    if (confidenceScore > 0.85) {
      return [];
    }

    const prompt = `
You are a legal intake specialist. Generate targeted follow-up questions to clarify case details and improve practice area classification.

CURRENT INFORMATION:
Practice Area: ${practiceArea}
Confidence Score: ${confidenceScore}
Transcript: ${transcript}
Structured Data: ${JSON.stringify(structuredData, null, 2)}

Generate 3-5 specific follow-up questions that will:
1. Clarify ambiguous case details
2. Confirm practice area classification
3. Extract missing critical information
4. Help assess urgency and risk more accurately

Questions should be:
- Clear and specific
- Relevant to the practice area
- Designed to elicit actionable information
- Professional in tone

Respond in JSON format:
{
  "questions": [
    "question1",
    "question2",
    "question3"
  ],
  "priority": "HIGH|MEDIUM|LOW"
}
`;

    try {
      const response = await this.openai.chat.completions.create({
        model: "gpt-4",
        messages: [
          {
            role: "system",
            content: "You are an expert legal intake specialist. Generate clear, targeted follow-up questions."
          },
          {
            role: "user",
            content: prompt
          }
        ],
        temperature: 0.5,
        max_tokens: 400
      });

      const result = JSON.parse(response.choices[0].message.content);
      return result.questions;
    } catch (error) {
      console.error('Error generating follow-up questions:', error);
      return [];
    }
  }
}

module.exports = AIService;