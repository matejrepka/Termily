// Debug version - minimal background script for testing
console.log('🚀 DEBUG: Background script starting...');

// Simple message handler for debugging
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  console.log('🔍 DEBUG: Message received:', request);
  
  if (request.action === 'ping') {
    console.log('🏓 DEBUG: Ping received, sending pong');
    sendResponse({ success: true, message: 'pong' });
    return false;
  }
  
  if (request.action === 'testAPI') {
    console.log('🧪 DEBUG: API test requested');
    
    // Test direct API call
    testDirectAPI(request.question)
      .then(result => {
        console.log('✅ DEBUG: API test success:', result);
        sendResponse({ success: true, answer: result });
      })
      .catch(error => {
        console.error('❌ DEBUG: API test failed:', error);
        sendResponse({ success: false, error: error.message });
      });
    
    return true; // Keep channel open
  }
  
  // Provide a simple mock analysis result for popup during development
  if (request.action === 'getAnalysisResults') {
    console.log('🧾 DEBUG: getAnalysisResults requested');
    const mock = {
      riskLevel: 'medium',
      overallScore: 65,
      summary: 'Sample analysis: some potential concerns found in data-sharing and broad content rights.',
      redFlags: [
        {
          severity: 'high',
          category: 'data_privacy',
          title: 'Possible data sharing with third parties',
          description: 'The terms indicate that user data may be shared with partners and advertisers.',
          quote: 'We may share your information with third parties.'
        }
      ],
      positiveAspects: [
        { category: 'transparency', description: 'Provides a clear cookie section.' }
      ],
      recommendations: [
        'Limit sharing of sensitive personal information.',
        'Review account and privacy settings on the site.'
      ],
      dataCollection: {
        scope: 'moderate',
        thirdPartySharing: 'limited',
        userControl: 'medium',
        details: 'Collects usage metrics and may share aggregated data.'
      },
      url: request.url || 'https://example.com/terms',
      analysisDate: new Date().toISOString(),
      contentLength: 5234
    };

    sendResponse({ success: true, results: mock });
    return false;
  }

  if (request.action === 'requestAnalysis' || request.action === 'forceAnalysis') {
    console.log('🛠️ DEBUG: request/forceAnalysis received, simulating work');
    // Simulate accepting the request and returning immediately
    sendResponse({ success: true });
    return false;
  }

  console.warn('⚠️ DEBUG: Unknown action:', request.action);
  sendResponse({ success: false, error: 'Unknown action' });
  return false;
});

async function testDirectAPI(question) {
  const API_KEY = "AIzaSyAiyRjKd6TOsSkH-EaZpa4Izx7PzFytMXc";
  const API_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash-latest:generateContent";
  
  console.log('🌐 DEBUG: Making API call...');
  console.log('📝 DEBUG: Question:', question);
  
  try {
    const url = `${API_URL}?key=${API_KEY}`;
    const body = JSON.stringify({
      contents: [{
        parts: [{ text: question }]
      }]
    });
    
    console.log('📤 DEBUG: Sending fetch request...');
    
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: body
    });
    
    console.log('📥 DEBUG: Response received:', response.status);
    
    if (!response.ok) {
      const errorText = await response.text();
      console.error('💥 DEBUG: Response error:', errorText);
      throw new Error(`HTTP ${response.status}: ${errorText}`);
    }
    
    const data = await response.json();
    console.log('📊 DEBUG: Response data:', data);
    
    const answer = data.candidates?.[0]?.content?.parts?.[0]?.text;
    console.log('💡 DEBUG: Extracted answer:', answer);
    
    return answer || 'No answer found';
    
  } catch (error) {
    console.error('🔥 DEBUG: API call error:', error);
    throw error;
  }
}

console.log('✨ DEBUG: Background script loaded successfully');