const axios = require('axios');

// Configuration
const API_BASE_URL = process.env.API_BASE_URL || 'http://localhost:3000';

// Sample case data for testing
const sampleCases = [
  {
    name: "Personal Injury Case",
    data: {
      transcript: "Hi, I was in a car accident last Tuesday on Highway 101. A truck ran a red light and hit my driver's side door. I've been having severe neck and back pain since then. I went to the emergency room and they said I have whiplash and a concussion. I've been out of work for a week and my medical bills are already over $10,000. The truck driver's insurance company is calling me but I don't know what to say. My car is totaled and I'm really worried about how I'm going to pay for everything.",
      callerInfo: {
        name: "Michael Johnson",
        phone: "555-0123",
        email: "michael.johnson@email.com"
      },
      caseSummary: "Car accident with neck and back injuries, significant medical bills, lost wages"
    }
  },
  {
    name: "Criminal Defense Case",
    data: {
      transcript: "I need help. I was arrested last night for DUI. I was at a friend's birthday party and had a couple of drinks over 4 hours. I thought I was fine to drive, but I got pulled over for a broken taillight. The officer gave me a breathalyzer and I blew a 0.09. They took me to jail and I have a court date next Tuesday. I've never been in trouble before and I'm really scared. I have a commercial driver's license for my job and this could ruin my career.",
      callerInfo: {
        name: "Robert Chen",
        phone: "555-0124",
        email: "robert.chen@email.com"
      },
      caseSummary: "First-time DUI arrest, breathalyzer 0.09, court date scheduled, CDL at risk"
    }
  },
  {
    name: "Family Law Case",
    data: {
      transcript: "My husband and I have been married for 12 years and we have two kids, ages 8 and 11. He told me last month he wants a divorce because he's been having an affair with his coworker. I've been a stay-at-home mom for the past 8 years and I don't have any recent work experience. He makes about $150,000 a year and we own our house together, which is worth about $600,000. I'm really worried about being able to support the kids and keeping them in their school. He's talking about moving to an apartment and wants joint custody, but I don't think that's fair since I've been their primary caregiver.",
      callerInfo: {
        name: "Jennifer Martinez",
        phone: "555-0125",
        email: "jennifer.martinez@email.com"
      },
      caseSummary: "Divorce proceeding after 12-year marriage, two children, marital home, stay-at-home spouse seeking custody and support"
    }
  },
  {
    name: "Corporate Law Case",
    data: {
      transcript: "I own a small software company with 15 employees. We signed a contract with a major client six months ago to develop a custom CRM system for $250,000. We delivered the project on time and they accepted it, but now they're refusing to pay the final $100,000 installment, claiming the software doesn't meet their requirements even though it matches the specifications exactly. We have emails showing they approved each milestone. This is putting us in a really difficult position with cash flow and we might have to lay off people if we don't get paid soon. The contract has an arbitration clause, but we're not sure if we should pursue that or go straight to litigation.",
      callerInfo: {
        name: "David Thompson",
        phone: "555-0126",
        email: "david.thompson@techcorp.com"
      },
      caseSummary: "Breach of contract dispute, $100,000 unpaid invoice, completed software project, client refusing final payment"
    }
  },
  {
    name: "Real Estate Case",
    data: {
      transcript: "I'm buying my first home and we're supposed to close next Friday. We found out during the title search that there's a lien on the property from the previous owner's unpaid contractor work from 3 years ago. The seller says they'll take care of it but they keep delaying. My mortgage lender is getting nervous and might not fund the loan if this isn't resolved. I'm also concerned because during the home inspection, we found some mold in the basement that the seller didn't disclose. The house is $450,000 and I've already spent $3,000 on inspections and appraisals. I don't want to lose the house or my money, but I'm worried about taking on these problems.",
      callerInfo: {
        name: "Sarah Williams",
        phone: "555-0127",
        email: "sarah.williams@email.com"
      },
      caseSummary: "Real estate purchase with title lien and undisclosed mold issues, pending closing, potential financing problems"
    }
  }
];

async function testIntakeAnalysis() {
  console.log('🚀 Testing LuxeFront Legal Intake System\n');
  console.log('=====================================\n');

  try {
    // Test health check first
    console.log('1. Checking API health...');
    const healthResponse = await axios.get(`${API_BASE_URL}/intake/health`);
    console.log('✅ Health check passed:', healthResponse.data.data.status);
    console.log();

    // Test each sample case
    for (let i = 0; i < sampleCases.length; i++) {
      const testCase = sampleCases[i];
      console.log(`${i + 2}. Testing ${testCase.name}...`);
      
      try {
        const response = await axios.post(`${API_BASE_URL}/intake/analyze`, testCase.data);
        
        if (response.data.success) {
          const result = response.data.data;
          console.log('✅ Analysis completed successfully!');
          console.log(`   Practice Area: ${result.practiceArea}`);
          console.log(`   Confidence Score: ${(result.confidenceScore * 100).toFixed(1)}%`);
          console.log(`   Urgency Level: ${result.urgencyLevel}`);
          console.log(`   Risk Score: ${result.riskScore}/100`);
          console.log(`   Case Value Estimate: $${result.caseValueEstimate?.toLocaleString() || 'TBD'}`);
          
          if (result.followUpQuestions && result.followUpQuestions.length > 0) {
            console.log(`   Follow-up Questions: ${result.followUpQuestions.length}`);
          }
          
          console.log(`   Case ID: ${result.caseId}`);
          
          // Test case summary generation
          try {
            const summaryResponse = await axios.post(`${API_BASE_URL}/intake/${result.caseId}/summary`);
            if (summaryResponse.data.success) {
              console.log('   ✅ Case summary generated');
            }
          } catch (summaryError) {
            console.log('   ⚠️  Case summary generation failed (expected without API key)');
          }
          
        } else {
          console.log('❌ Analysis failed:', response.data.error);
        }
      } catch (error) {
        if (error.response && error.response.status === 500) {
          console.log('⚠️  Analysis failed - likely missing OpenAI API key');
          console.log('   (This is expected without proper API configuration)');
        } else {
          console.log('❌ Analysis failed:', error.message);
        }
      }
      
      console.log();
    }

    console.log('=====================================');
    console.log('🏁 Testing completed!');
    console.log('\nTo run the full system:');
    console.log('1. Set up your OpenAI API key in .env file');
    console.log('2. Install dependencies: npm install');
    console.log('3. Start the server: npm run dev');
    console.log('4. Test with real API calls\n');

  } catch (error) {
    console.error('❌ Health check failed - server may not be running');
    console.error('Make sure the server is started with: npm run dev');
  }
}

// Run the test
if (require.main === module) {
  testIntakeAnalysis().catch(console.error);
}

module.exports = { testIntakeAnalysis, sampleCases };