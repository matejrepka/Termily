/**
 * Termily Terms Analyzer Module
 * 
 * Analyzes Terms of Service and Privacy Policy content
 */

// Create debug logger for analyzer
let analyzerDebugLogger;
try {
  if (typeof globalThis !== 'undefined' && globalThis.createDebugLogger) {
    analyzerDebugLogger = globalThis.createDebugLogger('analyzer');
  } else {
    analyzerDebugLogger = {
      debug: console.log,
      info: console.info,
      warn: console.warn,
      error: console.error,
      trackAPICall: () => ({ success: () => {}, error: () => {} })
    };
  }
  analyzerDebugLogger.info('🧠 Analyzer module initialized');
} catch (e) {
  analyzerDebugLogger = {
    debug: console.log,
    info: console.info,
    warn: console.warn,
    error: console.error,
    trackAPICall: () => ({ success: () => {}, error: () => {} })
  };
}

// Access API configuration from global scope (already loaded by background.js)
try {
  if (typeof globalThis.GEMINI_API_KEY !== 'undefined') {
    analyzerDebugLogger.info('✅ API Key available from global scope');
  }
  if (typeof globalThis.GEMINI_API_URL !== 'undefined') {
    analyzerDebugLogger.info('✅ API URL available from global scope:', globalThis.GEMINI_API_URL);
  }
} catch (e) {
  analyzerDebugLogger.error('❌ Error accessing API config:', e);
}

// Main analysis function
async function analyzeTerms(content, options = {}) {
  analyzerDebugLogger.info('🔍 Starting analysis', { 
    length: content?.length,
    hasApiKey: !!globalThis.GEMINI_API_KEY,
    hasApiUrl: !!globalThis.GEMINI_API_URL,
    sourceUrl: options.sourceUrl || 'Not specified'
  });

  console.log('🤖 DEBUG: AI Analysis Input:', {
    contentLength: content?.length,
    sourceUrl: options.sourceUrl || 'Not specified',
    contentPreview: content?.substring(0, 200) + '...',
    fullContentSample: content?.substring(0, 500)
  });
  
  if (!content || typeof content !== 'string') {
    analyzerDebugLogger.error('❌ Invalid content');
    throw new Error('Invalid content provided');
  }

  // Check if we can use Gemini API
  if (globalThis.GEMINI_API_KEY && globalThis.GEMINI_API_URL) {
    try {
      analyzerDebugLogger.info('🤖 Using Gemini API for analysis');
      return await analyzeWithGeminiAPI(content, options.sourceUrl);
    } catch (error) {
      analyzerDebugLogger.error('❌ Gemini API failed:', error);
      analyzerDebugLogger.warn('⚠️ Falling back to mock analysis');
    }
  }

  // Mock analysis fallback
  analyzerDebugLogger.info('🎭 Using mock analysis');
  await new Promise(resolve => setTimeout(resolve, 1500));
  
  const result = {
    riskLevel: 'medium',
    riskScore: 45,
    summary: 'Analysis completed with mock data for testing. Content detected Terms of Service content.',
    redFlags: [
      'Sample red flag: This is test data to verify the extension works',
      'Terms may be changed without notice (common clause)',
      'Standard data collection practices mentioned'
    ],
    recommendations: [
      'Review terms carefully as this is mock analysis',
      'Enable Gemini API for real AI-powered analysis',
      'Check specific sections mentioned in red flags'
    ],
    analysisDate: new Date().toISOString(),
    contentLength: content.length,
    analysisMethod: 'mock-analysis'
  };
  
  analyzerDebugLogger.info('✅ Mock analysis complete', { riskLevel: result.riskLevel });
  return result;
}

// Simple Gemini API analysis function
async function analyzeWithGeminiAPI(content, sourceUrl) {
  // Strip excessive whitespace from content before analysis
  const cleanedContent = content.replace(/\s+/g, ' ').trim();
  
  const prompt = `Analyze this Terms of Service content for potential red flags and user concerns. Respond with a JSON object containing riskLevel (low/medium/high), summary, redFlags array, and recommendations array:\n\n${cleanedContent.substring(0, 5000)}`;
  
  console.log('🤖 DEBUG: AI Prompt being sent:', {
    promptLength: prompt.length,
    sourceUrl: sourceUrl || 'Not specified',
    originalContentLength: content.length,
    cleanedContentLength: cleanedContent.length,
    contentSample: cleanedContent.substring(0, 300),
    prompt: prompt.substring(0, 200) + '...'
  });
  
  // 🔍 ENHANCED DEBUG: Show full prompt in console and download as file
  console.log('\n🤖 ===== FULL AI PROMPT =====');
  console.log('📝 Complete prompt being sent to AI:');
  console.log('📊 Source URL:', sourceUrl || 'Not specified');
  console.log('📄 Original Content Length:', content.length, 'characters');
  console.log('📄 Cleaned Content Length:', cleanedContent.length, 'characters');
  console.log('📝 Prompt Length:', prompt.length, 'characters');
  console.log('\n--- PROMPT START ---');
  console.log(prompt);
  console.log('--- PROMPT END ---');
  console.log('🤖 ===== PROMPT LOGGING COMPLETE =====\n');
  
  // 💾 Download prompt as text file for debugging
  try {
    const promptData = {
      timestamp: new Date().toISOString(),
      sourceUrl: sourceUrl || 'Not specified',
      originalContentLength: content.length,
      cleanedContentLength: cleanedContent.length,
      promptLength: prompt.length,
      fullPrompt: prompt,
      rawContent: content,
      cleanedContent: cleanedContent
    };
    
    const promptText = `TERMILY AI PROMPT DEBUG FILE
Generated: ${promptData.timestamp}
Source URL: ${promptData.sourceUrl}
Original Content Length: ${promptData.originalContentLength} characters
Cleaned Content Length: ${promptData.cleanedContentLength} characters
Prompt Length: ${promptData.promptLength} characters

===== FULL PROMPT SENT TO AI =====
${prompt}

===== RAW CONTENT (first 10,000 chars) =====
${content.substring(0, 10000)}${content.length > 10000 ? '\n\n... (original content truncated for file size)' : ''}

===== CLEANED CONTENT (first 10,000 chars) =====
${cleanedContent.substring(0, 10000)}${cleanedContent.length > 10000 ? '\n\n... (cleaned content truncated for file size)' : ''}

===== END OF DEBUG FILE =====`;
    
    // Create download blob and trigger download
    const blob = new Blob([promptText], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `termily-prompt-${Date.now()}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    console.log('💾 AI prompt downloaded as text file for debugging');
  } catch (error) {
    console.warn('⚠️ Failed to download prompt file:', error);
  }
  
  const response = await fetch(`${globalThis.GEMINI_API_URL}?key=${globalThis.GEMINI_API_KEY}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.2, maxOutputTokens: 1024 }
    })
  });

  if (!response.ok) {
    throw new Error(`API error: ${response.status}`);
  }

  const data = await response.json();
  const resultText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
  
  try {
    const parsed = JSON.parse(resultText.replace(/```json\n?|```\n?/g, ''));
    return {
      ...parsed,
      analysisDate: new Date().toISOString(),
      contentLength: content.length,
      cleanedContentLength: cleanedContent.length,
      analysisMethod: 'gemini-api'
    };
  } catch {
    // Fallback if JSON parsing fails
    return {
      riskLevel: 'medium',
      summary: 'AI analysis completed but response format was unclear',
      redFlags: ['Response parsing failed - manual review recommended'],
      recommendations: ['Review the full terms document manually'],
      analysisDate: new Date().toISOString(),
      contentLength: content.length,
      cleanedContentLength: cleanedContent.length,
      analysisMethod: 'gemini-api-fallback'
    };
  }
}

// Export globally
if (typeof globalThis !== 'undefined') {
  globalThis.analyzeTerms = analyzeTerms;
  analyzerDebugLogger.debug('✅ Function exported to globalThis');
}