import OpenAI from 'openai';
import dotenv from 'dotenv';

dotenv.config();

if (!process.env.OPENAI_API_KEY) {
  throw new Error('OPENAI_API_KEY environment variable is required');
}

export const openaiClient = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

export const generateWhisperSummary = async (context: {
  callerInfo: any;
  caseContext: any;
  urgencyInfo: any;
  previousInteractions?: any[];
}) => {
  const prompt = `Generate a concise, actionable attorney briefing (under 500 words) for the following case transfer:

CALLER INFORMATION:
- Name: ${context.callerInfo.name}
- VIP Status: ${context.callerInfo.isVip}
- Previous Cases: ${context.callerInfo.previousCases}
- Last Contact: ${context.callerInfo.lastContact}
- Flags: ${context.callerInfo.flags.join(', ')}

CASE CONTEXT:
- Case Type: ${context.caseContext.caseType}
- Practice Area: ${context.caseContext.practiceArea}
- Description: ${context.caseContext.description}
- Conflict Flags: ${context.caseContext.conflictFlags.join(', ')}
- Similar Past Cases: ${context.caseContext.similarCases}

URGENCY INFORMATION:
- Level: ${context.urgencyInfo.level}
- Requires Immediate Action: ${context.urgencyInfo.requiresImmediateAction}
- Escalation Needed: ${context.urgencyInfo.escalationNeeded}

${context.previousInteractions ? `
PREVIOUS INTERACTIONS:
${context.previousInteractions.map((interaction: any) => 
  `- ${interaction.type} via ${interaction.channel} on ${interaction.createdAt}: ${interaction.summary}`
).join('\n')}
` : ''}

Please provide:
1. Executive summary of the situation
2. Key action items for the attorney
3. Any critical warnings or conflicts
4. Recommended next steps

Keep the briefing concise and focused on actionable information.`;

  try {
    const completion = await openaiClient.chat.completions.create({
      model: 'gpt-4-turbo-preview',
      messages: [
        {
          role: 'system',
          content: 'You are a legal practice management expert generating concise attorney briefings. Focus on actionable information and critical details.'
        },
        {
          role: 'user',
          content: prompt
        }
      ],
      max_tokens: 600,
      temperature: 0.3,
    });

    return completion.choices[0]?.message?.content || '';
  } catch (error) {
    console.error('Error generating Whisper summary:', error);
    throw new Error('Failed to generate attorney briefing');
  }
};