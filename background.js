/**
 * Termily Background Service Worker (Manifest V3)
 * 
 * This service worker coordinates the Terms of Service analysis process:
 * 1. Listens for tab updates and page navigation
 * 2. Communicates with content scripts to scan for ToS content
 * 3. Stores analysis results for popup display
 * 4. Manages extension state and badge updates
 */

// Load debug logger first
let debugLogger;
try {
  importScripts('debug-logger.js');
  debugLogger = createDebugLogger('background');
  debugLogger.info('🚀 Background script initialization started');
} catch (error) {
  console.error('Failed to load debug logger:', error);
  // Fallback to basic console logging
  debugLogger = {
    debug: console.log,
    info: console.info,
    warn: console.warn,
    error: console.error,
    trackAPICall: () => ({ success: () => {}, error: () => {} }),
    trackMessage: () => {},
    trackAnalysisStage: () => {},
    timeFunction: (name, fn) => fn()
  };
}

// Load API key from config.js and expose globally
try {
  debugLogger.debug('Loading config.js...');
  importScripts('config.js');
  debugLogger.debug('config.js loaded successfully');
  
  debugLogger.debug('Loading analyzer.js...');
  importScripts('analyzer.js');
  debugLogger.debug('analyzer.js loaded successfully');
  
  // Debug: Check if analyzeTerms is available immediately after import
  debugLogger.debug('Checking analyzeTerms after import:', typeof analyzeTerms);
  debugLogger.debug('Checking globalThis.analyzeTerms after import:', typeof globalThis.analyzeTerms);
  debugLogger.debug('Available keys in globalThis:', Object.keys(globalThis).filter(key => key.includes('analyze')));
  
  // Verify API configuration
  if (typeof GEMINI_API_KEY !== 'undefined' && GEMINI_API_KEY) {
    debugLogger.info('✅ GEMINI_API_KEY is configured');
  } else {
    debugLogger.error('❌ GEMINI_API_KEY is not configured');
  }
  
  if (typeof GEMINI_API_URL !== 'undefined' && GEMINI_API_URL) {
    debugLogger.info('✅ GEMINI_API_URL is configured:', GEMINI_API_URL);
  } else {
    debugLogger.error('❌ GEMINI_API_URL is not configured');
  }
  
} catch (error) {
  debugLogger.error('Error loading scripts:', error);
}

/**
 * Handle requests to analyze current page
 */
async function handleRequestAnalysis(request, sendResponse) {
  const tabId = request.tabId;
  debugLogger.info('🔍 Handle request analysis for tab:', tabId);
  
  try {
    // Clear existing results and start fresh analysis
    extensionState.analysisResults.delete(tabId);
    extensionState.scanningTabs.delete(tabId);
    
    debugLogger.debug('Cleared existing state, starting scan...');
    await scanPageForTerms(tabId, request.url);
    
    debugLogger.info('✅ Analysis request completed successfully');
    sendResponse({ success: true });
  } catch (error) {
    debugLogger.error('❌ Error requesting analysis:', error);
    sendResponse({ success: false, error: error.message });
  }
}

/**
 * Handle requests to force analysis of current page
 */
async function handleForceAnalysis(request, sendResponse) {
  const tabId = request.tabId;
  
  try {
    // Clear any existing state
    extensionState.analysisResults.delete(tabId);
    extensionState.scanningTabs.delete(tabId);
    
    // Force new scan
    await scanPageForTerms(tabId, request.url);
    
    sendResponse({ success: true });
  } catch (error) {
    console.error('Error forcing analysis:', error);
    sendResponse({ success: false, error: error.message });
  }
}

// Make API keys available globally for analyzer.js
if (typeof GEMINI_API_KEY !== 'undefined') {
  globalThis.GEMINI_API_KEY = GEMINI_API_KEY;
  debugLogger.info('✅ GEMINI_API_KEY set globally');
} else {
  debugLogger.error('❌ GEMINI_API_KEY not found');
}
if (typeof GEMINI_API_URL !== 'undefined') {
  globalThis.GEMINI_API_URL = GEMINI_API_URL;
  debugLogger.info('✅ GEMINI_API_URL set globally');
} else {
  debugLogger.error('❌ GEMINI_API_URL not found');
}

debugLogger.info('🏁 Background script initialization complete');

// Extension state management
const extensionState = {
  analysisResults: new Map(), // tabId -> analysis result
  scanningTabs: new Set(),    // tabs currently being scanned
  processUpdates: new Map(),  // tabId -> array of process updates
  apiConfig: {
    // TODO: Replace with your actual API configuration
    endpoint: 'https://your-api-endpoint.com/analyze',
    apiKey: 'YOUR_API_KEY_HERE'
  }
};

// Initialize extension on startup
chrome.runtime.onStartup.addListener(() => {
  console.log('Termily extension started');
  initializeExtension();
});

chrome.runtime.onInstalled.addListener((details) => {
  console.log('Termily extension installed/updated:', details.reason);
  initializeExtension();
});

/**
 * Initialize extension settings and clear any stale data
 */
function initializeExtension() {
  // Clear any stale analysis data
  extensionState.analysisResults.clear();
  extensionState.scanningTabs.clear();
  
  // Set default badge
  chrome.action.setBadgeText({ text: '' });
  chrome.action.setBadgeBackgroundColor({ color: '#4CAF50' });
}

/**
 * Listen for tab updates to trigger Terms of Service scanning
 */
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  // Only process when page loading is complete
  if (changeInfo.status !== 'complete' || !tab.url) {
    return;
  }
  
  // Skip chrome:// and other internal pages
  if (tab.url.startsWith('chrome://') || tab.url.startsWith('moz-extension://')) {
    return;
  }
  
  console.log('Tab updated, checking for ToS content:', tab.url);
  
  try {
    await scanPageForTerms(tabId, tab.url);
  } catch (error) {
    console.error('Error scanning page for terms:', error);
    handleScanError(tabId, error);
  }
});

/**
 * Scan page for Terms of Service content
 * @param {number} tabId - The ID of the tab to scan
 * @param {string} url - The URL of the page to scan
 */
async function scanPageForTerms(tabId, url) {
  if (extensionState.scanningTabs.has(tabId)) {
    debugLogger.warn('⚠️ Already scanning tab, skipping:', tabId);
    return;
  }
  
  debugLogger.info('🔍 Starting scan for Terms content', { tabId, url });
  
  extensionState.scanningTabs.add(tabId);
  updateBadge(tabId, 'scanning');
  
  try {
    debugLogger.debug('Set up content script scan timeout (10s)');
    
    // The content script will automatically analyze the page and send results
    // We just need to wait for the content script to send 'termsContentFound' message
    // If no message is received within a reasonable time, we'll assume no terms found
    const timeoutId = setTimeout(() => {
      if (extensionState.scanningTabs.has(tabId)) {
        debugLogger.warn('⏰ No ToS content found on page (timeout after 10s)');
        extensionState.scanningTabs.delete(tabId);
        updateBadge(tabId, 'none');
        
        // Send timeout update
        addProcessUpdate(tabId, {
          status: 'timeout',
          message: 'Analysis timeout - no Terms content detected within 10 seconds',
          timestamp: Date.now()
        });
      }
    }, 10000); // 10 second timeout
    
    // Store timeout ID so we can clear it if needed
    if (!extensionState.scanTimeouts) {
      extensionState.scanTimeouts = new Map();
    }
    extensionState.scanTimeouts.set(tabId, timeoutId);
    
    debugLogger.debug('✅ Scan setup complete, waiting for content script response');
    
  } catch (error) {
    debugLogger.error('❌ Error setting up content script scan:', error);
    handleScanError(tabId, error);
  }
}

/**
 * Process extracted Terms of Service content and perform AI analysis
 * @param {number} tabId - The tab ID
 * @param {Object} termsData - Extracted terms data
 */
async function processTermsContent(tabId, termsData) {
  debugLogger.info('🧠 Processing ToS content for tab:', tabId);
  debugLogger.debug('Terms data received:', {
    type: termsData.type,
    strategy: termsData.strategy,
    contentLength: termsData.content?.length,
    foundUrls: termsData.foundUrls?.length
  });
  
  // 🔍 DEBUG: Show detailed analysis information
  console.log('\n🧠 ===== PROCESSING TERMS CONTENT =====');
  console.log(`📋 Tab ID: ${tabId}`);
  console.log(`📊 Content Length: ${termsData.content?.length || 0} characters`);
  console.log(`🎯 Strategy: ${termsData.strategy}`);
  console.log(`📑 Type: ${termsData.type}`);
  console.log(`🎲 Confidence: ${termsData.confidence || 0}%`);
  console.log(`🔗 Found URLs: ${termsData.foundUrls?.length || 0}`);
  console.log(`📊 Analyzed Links: ${termsData.analyzedLinks?.length || 0}`);
  console.log(`⚡ Extraction Method: ${termsData.extractionMethod}`);
  
  if (termsData.bestLink) {
    console.log(`👑 Best Link: "${termsData.bestLink.text}" (${termsData.bestLink.confidence}%)`);
  }
  
  console.log('🧠 ===== CONTENT PROCESSING START =====\n');
  
  try {
    // Clear timeout if it exists
    if (extensionState.scanTimeouts?.has(tabId)) {
      clearTimeout(extensionState.scanTimeouts.get(tabId));
      extensionState.scanTimeouts.delete(tabId);
      debugLogger.debug('✅ Cleared scan timeout');
    }
    
    // Send loading state update to popup
    addProcessUpdate(tabId, {
      status: 'ai-analysis-starting',
      message: 'Starting AI analysis of detected content...',
      timestamp: Date.now()
    });
    
    // First, store the basic terms detection results immediately
    const baseResults = {
      found: true,
      url: termsData.url,
      termsType: termsData.type,
      content: termsData.content,
      timestamp: Date.now(),
      sourceUrl: termsData.sourceUrl,
      strategy: termsData.strategy,
      foundUrls: termsData.foundUrls || [termsData.url],
      confidence: termsData.confidence || 0,
      extractionMethod: termsData.extractionMethod || 'detected',
      analyzedLinks: termsData.analyzedLinks || [],
      totalLinksProcessed: termsData.totalLinksProcessed || 0,
      analysisStatus: 'processing'
    };
    
    // 🔍 DEBUG: Show source URL processing
    console.log('📍 SOURCE URL DEBUG:', {
      'Current Page URL (url)': termsData.url,
      'Terms Source URL (sourceUrl)': termsData.sourceUrl,
      'Will display in UI': termsData.sourceUrl || termsData.url,
      'Same as current page': termsData.sourceUrl === termsData.url,
      'Strategy used': termsData.strategy
    });
    
    // Store the basic results immediately so popup can show loading state
    extensionState.analysisResults.set(tabId, baseResults);
    updateBadge(tabId, 'scanning'); // Show that analysis is in progress
    
    debugLogger.debug('✅ Basic results stored for tab:', tabId);
    
    // Debug: Check if analyzer function is available
    debugLogger.debug('🔍 Checking AI analyzer availability...');
    debugLogger.debug('typeof analyzeTerms:', typeof analyzeTerms);
    debugLogger.debug('globalThis.analyzeTerms:', typeof globalThis.analyzeTerms);
    debugLogger.debug('GEMINI_API_KEY available:', typeof GEMINI_API_KEY !== 'undefined' && !!GEMINI_API_KEY);
    debugLogger.debug('globalThis.GEMINI_API_KEY available:', typeof globalThis.GEMINI_API_KEY !== 'undefined' && !!globalThis.GEMINI_API_KEY);
    
    // Try to perform AI analysis if available
    if (typeof analyzeTerms === 'function') {
      try {
        debugLogger.info('🤖 Starting AI analysis of terms content...');
        
        // Send AI analysis starting update
        addProcessUpdate(tabId, {
          status: 'ai-analysis-progress',
          message: `Analyzing ${termsData.analyzedLinks?.length || 1} links with AI...`,
          timestamp: Date.now()
        });
        
        // Track the API call
        const apiTracker = debugLogger.trackAPICall('POST', 'Gemini API');
        
        console.log('🤖 DEBUG: Background sending to AI analysis:', {
          sourceUrl: termsData.sourceUrl || termsData.url || 'Unknown',
          contentLength: termsData.content?.length,
          contentPreview: termsData.content?.substring(0, 200),
          termsDataKeys: Object.keys(termsData),
          strategy: termsData.strategy,
          method: termsData.method
        });
        
        const analysis = await debugLogger.timeFunction('AI Analysis', async () => {
          return await analyzeTerms(termsData.content, { 
            sourceUrl: termsData.sourceUrl || termsData.url || 'Unknown' 
          });
        });
        
        if (analysis) {
          apiTracker.success(analysis);
          debugLogger.info('✅ AI analysis completed successfully', {
            riskLevel: analysis.riskLevel,
            redFlagsCount: analysis.redFlags?.length,
            hasRecommendations: !!analysis.recommendations?.length
          });
          
          // Update results with successful AI analysis
          const finalResults = {
            ...baseResults,
            ...analysis,
            aiAnalysisCompleted: true,
            analysisStatus: 'success',
            analysisDate: new Date().toLocaleString(),
            analyzedLinksCount: termsData.analyzedLinks?.length || 1
          };
          
          extensionState.analysisResults.set(tabId, finalResults);
          
          // Update badge based on AI analysis risk level
          updateBadge(tabId, analysis.riskLevel || 'low');
          
          // Send success update
          addProcessUpdate(tabId, {
            status: 'ai-analysis-success',
            message: 'AI analysis completed successfully',
            timestamp: Date.now(),
            riskLevel: analysis.riskLevel
          });
          
          debugLogger.info('🏁 Analysis completed for tab:', tabId, 'Risk:', analysis.riskLevel);
        } else {
          apiTracker.error(new Error('Empty result'));
          throw new Error('AI analysis returned empty result');
        }
      } catch (aiError) {
        debugLogger.error('❌ AI analysis failed:', aiError);
        
        // Update results with failure state
        const failureResults = {
          ...baseResults,
          aiAnalysisCompleted: false,
          analysisStatus: 'failure',
          analysisError: aiError.message,
          failureReason: `Analysis failed: ${aiError.message}`,
          failureTime: new Date().toLocaleString(),
          failureLinksCount: termsData.analyzedLinks?.length || 1
        };
        
        extensionState.analysisResults.set(tabId, failureResults);
        updateBadge(tabId, 'none');
        
        // Send failure update
        addProcessUpdate(tabId, {
          status: 'ai-analysis-failure',
          message: `AI analysis failed: ${aiError.message}`,
          timestamp: Date.now(),
          error: aiError.message
        });
      }
    } else {
      debugLogger.warn('⚠️ AI analyzer not available');
      
      // Update with no AI available error
      const noAiResults = {
        ...baseResults,
        aiAnalysisCompleted: false,
        analysisStatus: 'failure',
        failureReason: 'AI analyzer not available',
        failureTime: new Date().toLocaleString(),
        failureLinksCount: termsData.analyzedLinks?.length || 1
      };
      
      extensionState.analysisResults.set(tabId, noAiResults);
      updateBadge(tabId, 'none');
      
      addProcessUpdate(tabId, {
        status: 'ai-analysis-failure',
        message: 'AI analyzer not configured',
        timestamp: Date.now(),
        error: 'AI service unavailable'
      });
    }
    
  } catch (error) {
    debugLogger.error('❌ Error processing terms content:', error);
    
    // Store error state
    const errorResults = {
      found: false,
      analysisStatus: 'failure',
      error: error.message,
      failureReason: `Processing failed: ${error.message}`,
      failureTime: new Date().toLocaleString(),
      timestamp: Date.now()
    };
    
    extensionState.analysisResults.set(tabId, errorResults);
    updateBadge(tabId, 'none');
    
    addProcessUpdate(tabId, {
      status: 'processing-error',
      message: `Processing error: ${error.message}`,
      timestamp: Date.now(),
      error: error.message
    });
  } finally {
    // Remove from scanning state
    extensionState.scanningTabs.delete(tabId);
    debugLogger.debug('🏁 Removed tab from scanning state:', tabId);
  }
}

/**
 * Update extension badge based on analysis results
 * @param {number} tabId - The tab ID
 * @param {string} status - Status: 'scanning', 'none', 'low', 'medium', 'high'
 */
function updateBadge(tabId, status) {
  const badgeConfig = {
    scanning: { text: '...', color: '#FFC107' },
    none: { text: '', color: '#4CAF50' },
    low: { text: '✓', color: '#4CAF50' },
    medium: { text: '!', color: '#FF9800' },
    high: { text: '!!', color: '#F44336' }
  };
  
  const config = badgeConfig[status] || badgeConfig.none;
  
  chrome.action.setBadgeText({ text: config.text, tabId: tabId });
  chrome.action.setBadgeBackgroundColor({ color: config.color, tabId: tabId });
}

/**
 * Add a process update to the log for a specific tab
 */
function addProcessUpdate(tabId, update) {
  if (!extensionState.processUpdates.has(tabId)) {
    extensionState.processUpdates.set(tabId, []);
  }
  
  extensionState.processUpdates.get(tabId).push(update);
  
  // Keep only the last 50 updates to prevent memory issues
  const updates = extensionState.processUpdates.get(tabId);
  if (updates.length > 50) {
    extensionState.processUpdates.set(tabId, updates.slice(-50));
  }
}

/**
 * Handle scanning errors
 * @param {number} tabId - The tab ID
 * @param {Error} error - The error that occurred
 */
function handleScanError(tabId, error) {
  console.error('Scan error for tab:', tabId, error);
  extensionState.scanningTabs.delete(tabId);
  updateBadge(tabId, 'none');
  
  // Store error state for popup display
  extensionState.analysisResults.set(tabId, {
    error: true,
    message: 'Failed to analyze page content',
    timestamp: Date.now()
  });
}

/**
 * Handle messages from popup and content scripts
 */
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  debugLogger.trackMessage(request.action, 'received', { sender: sender.tab?.id || 'popup' });
  
  // Handle ping immediately for testing
  if (request.action === 'ping') {
    debugLogger.debug('Received ping, sending pong');
    sendResponse({ pong: true, timestamp: Date.now() });
    return false; // Synchronous response
  }
  
  try {
    switch (request.action) {
      case 'processUpdate':
        debugLogger.debug('Handling processUpdate');
        handleProcessUpdate(request, sender, sendResponse);
        return false; // Synchronous response
        
      case 'getProcessUpdates':
        console.log('Handling getProcessUpdates');
        handleGetProcessUpdates(request, sendResponse);
        return false; // Synchronous response
        
      case 'clearProcessUpdates':
        console.log('Handling clearProcessUpdates');
        handleClearProcessUpdates(request, sendResponse);
        return false; // Synchronous response
        
      case 'linkProcessingUpdate':
        console.log('Handling linkProcessingUpdate');
        handleLinkProcessingUpdate(request, sender, sendResponse);
        return false; // Synchronous response
        
      case 'getAnalysisResults':
        console.log('Handling getAnalysisResults');
        handleGetAnalysisResults(request, sendResponse);
        return true; // Keep message channel open for async response
        
      case 'requestAnalysis':
        console.log('Handling requestAnalysis');
        handleRequestAnalysis(request, sendResponse);
        return true;
        
      case 'forceAnalysis':
        console.log('Handling forceAnalysis');
        handleForceAnalysis(request, sendResponse);
        return true;
        
      case 'refreshAnalysis':
        console.log('Handling refreshAnalysis');
        handleRefreshAnalysis(request, sendResponse);
        return true;
        
      case 'clearResults':
        console.log('Handling clearResults');
        handleClearResults(request, sendResponse);
        return true;
        
      case 'termsContentFound':
        console.log('Handling termsContentFound');
        handleTermsContentFound(request, sender, sendResponse);
        return true;
        
      case 'noTermsFound':
        console.log('Handling noTermsFound');
        handleNoTermsFound(request, sender, sendResponse);
        return true;
        
      case 'testAPI':
        console.log('Handling testAPI');
        handleTestAPIPromise(request)
          .then(result => {
            console.log('testAPI promise resolved:', result);
            sendResponse(result);
          })
          .catch(error => {
            console.error('testAPI promise rejected:', error);
            sendResponse({ success: false, error: error.message });
          });
        return true; // Keep message channel open for async response
        
      case 'fetchPageContent':
        console.log('Handling fetchPageContent');
        if (request.url) {
          // Fetch external page content with host_permissions
          fetch(request.url)
            .then(response => {
              if (!response.ok) throw new Error(`HTTP ${response.status}`);
              return response.text();
            })
            .then(html => {
              // Remove script and style tags
              const cleaned = html
                .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
                .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, '');
              // Strip HTML tags to get text
              const text = cleaned.replace(/<[^>]+>/g, ' ');
              sendResponse({ success: true, content: text });
            })
            .catch(error => {
              console.error('Background fetch error:', error);
              sendResponse({ success: false, error: error.message });
            });
        } else {
          sendResponse({ success: false, error: 'No URL provided' });
        }
        return true; // Indicates async response
        
      case 'termsFound':
        // Store found TOS/Privacy URLs for the current tab
        const foundTabId = sender.tab ? sender.tab.id : null;
        if (foundTabId !== null) {
          extensionState.analysisResults.set(foundTabId, { foundUrls: request.urls, timestamp: Date.now() });
          updateBadge(foundTabId, 'low'); // Indicate detection
          console.log('Background stored found URLs for tab:', foundTabId, request.urls);
        }
        sendResponse({ success: true });
        return false;

      default:
        console.warn('Unknown message action:', request.action);
        sendResponse({ error: 'Unknown action' });
        return false;
    }
  } catch (error) {
    console.error('Error in message handler:', error);
    sendResponse({ success: false, error: error.message });
    return false;
  }
});

/**
 * Handle process update from content script
 */
function handleProcessUpdate(request, sender, sendResponse) {
  try {
    const tabId = sender.tab ? sender.tab.id : null;
    if (tabId === null) {
      sendResponse({ success: false, error: 'No tab ID available' });
      return;
    }
    
    // Initialize process updates array for this tab if needed
    if (!extensionState.processUpdates.has(tabId)) {
      extensionState.processUpdates.set(tabId, []);
    }
    
    const processUpdate = {
      status: request.status,
      message: request.message,
      data: request.data,
      timestamp: request.timestamp || Date.now()
    };
    
    // Add the update to the tab's process log
    extensionState.processUpdates.get(tabId).push(processUpdate);
    
    // Keep only the last 20 updates per tab to prevent memory issues
    const updates = extensionState.processUpdates.get(tabId);
    if (updates.length > 20) {
      updates.splice(0, updates.length - 20);
    }
    
    console.log(`Process update for tab ${tabId}:`, processUpdate);
    
    // 🔍 DEBUG: Enhanced process update visualization
    if (request.status.includes('strategy') || request.status.includes('success') || request.status === 'starting') {
      console.log('\n📊 ===== STRATEGY UPDATE =====');
      console.log(`📋 Tab ID: ${tabId}`);
      console.log(`🎯 Status: ${request.status.toUpperCase()}`);
      console.log(`📝 Message: ${request.message}`);
      
      if (request.data) {
        if (request.data.urls && request.data.urls.length > 0) {
          console.log(`🔗 URLs Found: ${request.data.urls.length}`);
          request.data.urls.forEach((url, index) => {
            console.log(`   ${index + 1}. ${url}`);
          });
        }
        
        if (request.data.bestLink) {
          console.log(`👑 Best Link: "${request.data.bestLink.text}" (${request.data.bestLink.confidence}%)`);
        }
        
        if (request.data.ranking && request.data.ranking.length > 0) {
          console.log(`📊 Top 3 Rankings:`);
          request.data.ranking.forEach((rank) => {
            console.log(`   ${rank}`);
          });
        }
      }
      
      console.log('📊 ===== STRATEGY UPDATE COMPLETE =====\n');
    }
    
    // Update badge based on status
    if (request.status === 'starting') {
      updateBadge(tabId, 'scanning');
    } else if (request.status === 'success' || request.status.includes('success')) {
      updateBadge(tabId, 'low'); // Found something
    } else if (request.status === 'no-results') {
      updateBadge(tabId, 'none');
    } else if (request.status === 'error') {
      updateBadge(tabId, 'none');
    }
    
    sendResponse({ success: true });
    
  } catch (error) {
    console.error('Error handling process update:', error);
    sendResponse({ success: false, error: error.message });
  }
}

/**
 * Handle link processing update from content script
 */
function handleLinkProcessingUpdate(request, sender, sendResponse) {
  try {
    const tabId = sender.tab ? sender.tab.id : null;
    if (tabId === null) {
      sendResponse({ success: false, error: 'No tab ID available' });
      return;
    }
    
    const processUpdate = {
      status: 'link-processing',
      stage: request.stage,
      message: request.message,
      linksCount: request.linksCount,
      currentLink: request.currentLink,
      totalLinks: request.totalLinks,
      linksAnalyzed: request.linksAnalyzed,
      validLinksFound: request.validLinksFound,
      timestamp: request.timestamp || Date.now()
    };
    
    // 🔍 DEBUG: Enhanced link processing visualization
    console.log('\n⚡ ===== LINK PROCESSING UPDATE =====');
    console.log(`📋 Tab ID: ${tabId}`);
    console.log(`🎯 Stage: ${request.stage.toUpperCase()}`);
    console.log(`📝 Message: ${request.message}`);
    
    switch (request.stage) {
      case 'starting':
        console.log(`🚀 Starting to analyze ${request.linksCount} detected links...`);
        break;
      case 'processing':
        console.log(`⚡ Processing link ${request.currentLink}/${request.totalLinks}`);
        const progress = Math.round((request.currentLink / request.totalLinks) * 100);
        console.log(`📊 Progress: ${progress}%`);
        break;
      case 'completed':
        console.log(`✅ Analysis Complete!`);
        console.log(`📊 Total Links Analyzed: ${request.linksAnalyzed}`);
        console.log(`✨ Valid Links Found: ${request.validLinksFound}`);
        const successRate = Math.round((request.validLinksFound / request.linksAnalyzed) * 100);
        console.log(`🎯 Success Rate: ${successRate}%`);
        break;
      case 'error':
        console.log(`❌ Error occurred during link processing`);
        break;
    }
    
    console.log('⚡ ===== PROCESSING UPDATE COMPLETE =====\n');
    
    // Add to process updates
    addProcessUpdate(tabId, processUpdate);
    
    console.log(`Link processing update for tab ${tabId}:`, processUpdate);
    
    // Update badge based on stage
    if (request.stage === 'starting' || request.stage === 'processing') {
      updateBadge(tabId, 'scanning');
    } else if (request.stage === 'completed' && request.validLinksFound > 0) {
      updateBadge(tabId, 'scanning'); // Still processing, will be updated by AI analysis
    } else if (request.stage === 'error') {
      updateBadge(tabId, 'none');
    }
    
    sendResponse({ success: true });
    
  } catch (error) {
    console.error('Error handling link processing update:', error);
    sendResponse({ success: false, error: error.message });
  }
}

/**
 * Handle request for process updates from popup
 */
function handleGetProcessUpdates(request, sendResponse) {
  try {
    const tabId = request.tabId;
    const updates = extensionState.processUpdates.get(tabId) || [];
    
    sendResponse({
      success: true,
      updates: updates,
      hasUpdates: updates.length > 0
    });
    
  } catch (error) {
    console.error('Error getting process updates:', error);
    sendResponse({ success: false, error: error.message });
  }
}

/**
 * Handle request to clear process updates
 */
function handleClearProcessUpdates(request, sendResponse) {
  try {
    const tabId = request.tabId;
    extensionState.processUpdates.delete(tabId);
    
    sendResponse({ success: true });
    
  } catch (error) {
    console.error('Error clearing process updates:', error);
    sendResponse({ success: false, error: error.message });
  }
}

/**
 * Handle request for analysis results from popup
 */
async function handleGetAnalysisResults(request, sendResponse) {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const results = extensionState.analysisResults.get(tab.id);
    const processUpdates = extensionState.processUpdates.get(tab.id) || [];
    
    sendResponse({
      success: true,
      results: results || null,
      processUpdates: processUpdates,
      isScanning: extensionState.scanningTabs.has(tab.id),
      tabUrl: tab.url
    });
  } catch (error) {
    console.error('Error getting analysis results:', error);
    sendResponse({ success: false, error: error.message });
  }
}

/**
 * Handle request to refresh analysis
 */
async function handleRefreshAnalysis(request, sendResponse) {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    
    // Clear existing results
    extensionState.analysisResults.delete(tab.id);
    
    // Trigger new scan
    await scanPageForTerms(tab.id, tab.url);
    
    sendResponse({ success: true });
  } catch (error) {
    console.error('Error refreshing analysis:', error);
    sendResponse({ success: false, error: error.message });
  }
}

/**
 * Handle request to clear results
 */
function handleClearResults(request, sendResponse) {
  try {
    const tabId = request.tabId;
    extensionState.analysisResults.delete(tabId);
    updateBadge(tabId, 'none');
    sendResponse({ success: true });
  } catch (error) {
    console.error('Error clearing results:', error);
    sendResponse({ success: false, error: error.message });
  }
}

/**
 * Handle terms content found message from content script
 */
async function handleTermsContentFound(request, sender, sendResponse) {
  try {
    const tabId = sender.tab.id;
    const termsData = request.data;
    
    console.log('Terms content found by content script:', termsData);
    
    // Check if no suitable links were found - avoid AI analysis
    if (!termsData.found || termsData.reason === 'no-suitable-links') {
      console.log('❌ No suitable Terms links found - skipping AI analysis to save credits');
      
      // Remove from scanning state
      extensionState.scanningTabs.delete(tabId);
      
      // Store unsuccessful result
      const unsuccessfulResult = {
        found: false,
        reason: termsData.reason || 'no-terms-detected',
        message: termsData.message || 'No Terms of Service or Privacy Policy found',
        method: termsData.method || 'scan-failed',
        timestamp: Date.now(),
        totalLinksScanned: termsData.totalLinksScanned || 0,
        termsLinksFound: termsData.termsLinksFound || 0,
        analysisStatus: 'no-links-found'
      };
      
      extensionState.analysisResults.set(tabId, unsuccessfulResult);
      updateBadge(tabId, 'none');
      
      // Send process update
      addProcessUpdate(tabId, {
        status: 'scan-complete-no-links',
        message: 'No Terms of Service or Privacy Policy links found on this page',
        timestamp: Date.now()
      });
      
      sendResponse({ success: true });
      return;
    }
    
    // 🔍 DEBUG: Display found links with clear visual formatting
    if (termsData.rankedLinks && termsData.rankedLinks.length > 0) {
      console.log('\n🔗 ===== FOUND TERMS LINKS =====');
      console.log(`📊 Total Links Found: ${termsData.rankedLinks.length}`);
      console.log(`🎯 Strategy Used: ${termsData.strategy || 'unknown'}`);
      console.log(`🌐 Source URL: ${termsData.sourceUrl || termsData.url}`);
      console.log('');
      
      termsData.rankedLinks.forEach((link, index) => {
        const rank = link.rank || (index + 1);
        const quality = link.quality || 'unknown';
        const confidence = link.confidence || 0;
        const isBest = link.isBest || rank === 1;
        
        console.log(`${isBest ? '👑' : '🔸'} Rank #${rank} ${isBest ? '(SELECTED FOR ANALYSIS)' : ''}`);
        console.log(`   📝 Text: "${link.text}"`);
        console.log(`   🔗 URL: ${link.absoluteUrl || link.href}`);
        console.log(`   📊 Confidence: ${confidence}% | Quality: ${quality}`);
        console.log(`   🏷️ Keywords: ${link.matchingKeywords?.join(', ') || 'none'}`);
        console.log('');
      });
      
      console.log('🎯 ===== LINK RANKING COMPLETE =====\n');
    } else if (termsData.foundUrls && termsData.foundUrls.length > 0) {
      console.log('\n🔗 ===== FOUND TERMS URLS =====');
      console.log(`📊 Total URLs Found: ${termsData.foundUrls.length}`);
      console.log(`🎯 Strategy Used: ${termsData.strategy || 'unknown'}`);
      
      termsData.foundUrls.forEach((url, index) => {
        console.log(`🔸 URL #${index + 1}: ${url}`);
      });
      
      console.log('🎯 ===== URL DISCOVERY COMPLETE =====\n');
    } else {
      console.log('\n⚠️ No ranked links or foundUrls in terms data');
    }
    
    // Remove from scanning state
    extensionState.scanningTabs.delete(tabId);
    
    // Process the terms content
    await processTermsContent(tabId, termsData);
    
    sendResponse({ success: true });
  } catch (error) {
    console.error('Error handling terms content found:', error);
    sendResponse({ success: false, error: error.message });
  }
}

/**
 * Handle no terms found message from content script
 */
function handleNoTermsFound(request, sender, sendResponse) {
  try {
    const tabId = sender.tab.id;
    
    console.log('No terms content found by content script');
    
    // Remove from scanning state
    extensionState.scanningTabs.delete(tabId);
    
    // Update badge to show no terms found
    updateBadge(tabId, 'none');
    
    sendResponse({ success: true });
  } catch (error) {
    console.error('Error handling no terms found:', error);
    sendResponse({ success: false, error: error.message });
  }
}

/**
 * Handle API test request from popup (Promise-based)
 */
async function handleTestAPIPromise(request) {
  console.log('handleTestAPIPromise called with:', request);
  
  try {
    console.log('Testing API with question:', request.question);
    
    // Check if we have the analyzer available
    if (typeof analyzeTerms !== 'function') {
      console.error('analyzeTerms function not available');
      throw new Error('AI analyzer not available');
    }
    
    console.log('Calling analyzeTerms...');
    
    // Call the AI analyzer directly with the question as content
    const result = await analyzeTerms(request.question);
    
    console.log('analyzeTerms returned:', result);
    
    if (result) {
      console.log('API test successful:', result);
      const answer = result.summary || result.answer || (typeof result === 'string' ? result : JSON.stringify(result));
      const response = { 
        success: true, 
        answer: answer || 'API test completed successfully'
      };
      console.log('Returning success response:', response);
      return response;
    } else {
      throw new Error('Invalid response from API');
    }
    
  } catch (error) {
    console.error('API test failed:', error);
    const errorResponse = { 
      success: false, 
      error: error.message || 'Failed to test API' 
    };
    console.log('Returning error response:', errorResponse);
    throw error; // Re-throw so the promise is rejected
  }
}

/**
 * Handle API test request from popup (Legacy version - kept for compatibility)
 */
async function handleTestAPI(request, sendResponse) {
  console.log('handleTestAPI called with:', request);
  
  try {
    console.log('Testing API with question:', request.question);
    
    // Check if we have the analyzer available
    if (typeof analyzeTerms !== 'function') {
      console.error('analyzeTerms function not available');
      throw new Error('AI analyzer not available');
    }
    
    console.log('Calling analyzeTerms...');
    
    // Call the AI analyzer directly with the question as content
    const result = await analyzeTerms(request.question);
    
    console.log('analyzeTerms returned:', result);
    
    if (result) {
      console.log('API test successful:', result);
      const answer = result.summary || result.answer || (typeof result === 'string' ? result : JSON.stringify(result));
      const response = { 
        success: true, 
        answer: answer || 'API test completed successfully'
      };
      console.log('Sending response:', response);
      sendResponse(response);
    } else {
      throw new Error('Invalid response from API');
    }
    
  } catch (error) {
    console.error('API test failed:', error);
    const errorResponse = { 
      success: false, 
      error: error.message || 'Failed to test API' 
    };
    console.log('Sending error response:', errorResponse);
    sendResponse(errorResponse);
  }
}