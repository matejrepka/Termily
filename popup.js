/**
 * Termily Popup JavaScript - Terms Analysis Interface
 */

/**
 * Strip excessive whitespace from text content
 */
function stripExcessiveWhitespace(text) {
  if (!text) return text;
  return text.replace(/\s+/g, ' ').trim();
}

// Initialize popup when DOM is loaded
document.addEventListener('DOMContentLoaded', async () => {
  console.log('Termily popup initialized');
  await initializePopup();
});

/**
 * Initialize the popup interface
 */
async function initializePopup() {
  try {
    // Get current tab to check for analysis results
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    
    if (tab) {
      console.log('Current tab:', tab.url);
      await loadAnalysisResults(tab.id, tab.url);
    } else {
      showError('Unable to access current tab');
    }
    
    setupEventListeners();
  } catch (error) {
    console.error('Error initializing popup:', error);
    showError('Failed to initialize Terms analyzer');
  }
}

/**
 * Set up event listeners for the popup interface
 */
function setupEventListeners() {
  // Original buttons
  const refreshBtn = document.getElementById('refreshBtn');
  const manualAnalyzeBtn = document.getElementById('manualAnalyzeBtn');
  const retryBtn = document.getElementById('retryBtn');
  
  // New process and debug buttons
  const showProcessBtn = document.getElementById('showProcessBtn');
  const hideProcessBtn = document.getElementById('hideProcessBtn');
  const refreshAnalysisBtn = document.getElementById('refreshAnalysisBtn');
  const debugModeBtn = document.getElementById('debugModeBtn');
  const exitDebugBtn = document.getElementById('exitDebugBtn');
  const clearDebugBtn = document.getElementById('clearDebugBtn');
  
  // Link analysis buttons
  const analyzeBestLinkBtn = document.getElementById('analyzeBestLinkBtn');
  const analyzeAllLinksBtn = document.getElementById('analyzeAllLinksBtn');
  const showLinksProcessBtn = document.getElementById('showLinksProcessBtn');
  
  // Debug strategy buttons
  const testStrategy1Btn = document.getElementById('testStrategy1Btn');
  const testStrategy2Btn = document.getElementById('testStrategy2Btn');
  const testStrategy3Btn = document.getElementById('testStrategy3Btn');
  const testAllStrategiesBtn = document.getElementById('testAllStrategiesBtn');
  
  // New analysis result buttons
  const showAnalysisBtn = document.getElementById('showAnalysisBtn');
  const showDetectedLinksBtn = document.getElementById('showDetectedLinksBtn');
  const retryAnalysisBtn = document.getElementById('retryAnalysisBtn');
  const showFailureLinksBtn = document.getElementById('showFailureLinksBtn');
  
  // Navigation buttons for detailed views
  const backToResultsBtn = document.getElementById('backToResultsBtn');
  const backToResultsFromLinksBtn = document.getElementById('backToResultsFromLinksBtn');
  
  // Set up event listeners
  if (refreshBtn) refreshBtn.addEventListener('click', handleRefresh);
  if (manualAnalyzeBtn) manualAnalyzeBtn.addEventListener('click', handleManualAnalyze);
  if (retryBtn) retryBtn.addEventListener('click', handleRetry);
  
  if (showProcessBtn) showProcessBtn.addEventListener('click', handleShowProcess);
  if (hideProcessBtn) hideProcessBtn.addEventListener('click', handleHideProcess);
  if (refreshAnalysisBtn) refreshAnalysisBtn.addEventListener('click', handleRefresh);
  if (debugModeBtn) debugModeBtn.addEventListener('click', handleDebugMode);
  if (exitDebugBtn) exitDebugBtn.addEventListener('click', handleExitDebug);
  if (clearDebugBtn) clearDebugBtn.addEventListener('click', handleClearDebug);
  
  if (analyzeBestLinkBtn) analyzeBestLinkBtn.addEventListener('click', handleAnalyzeBestLink);
  if (analyzeAllLinksBtn) analyzeAllLinksBtn.addEventListener('click', handleAnalyzeAllLinks);
  if (showLinksProcessBtn) showLinksProcessBtn.addEventListener('click', handleShowProcess);
  
  if (testStrategy1Btn) testStrategy1Btn.addEventListener('click', () => handleTestStrategy(1));
  if (testStrategy2Btn) testStrategy2Btn.addEventListener('click', () => handleTestStrategy(2));
  if (testStrategy3Btn) testStrategy3Btn.addEventListener('click', () => handleTestStrategy(3));
  if (testAllStrategiesBtn) testAllStrategiesBtn.addEventListener('click', () => handleTestStrategy('all'));
  
  // New analysis result button listeners
  if (showAnalysisBtn) showAnalysisBtn.addEventListener('click', handleShowAnalysis);
  if (showDetectedLinksBtn) showDetectedLinksBtn.addEventListener('click', handleShowDetectedLinks);
  if (retryAnalysisBtn) retryAnalysisBtn.addEventListener('click', handleRetryAnalysis);
  if (showFailureLinksBtn) showFailureLinksBtn.addEventListener('click', handleShowFailureLinks);
  
  // Navigation button listeners
  if (backToResultsBtn) backToResultsBtn.addEventListener('click', handleBackToResults);
  if (backToResultsFromLinksBtn) backToResultsFromLinksBtn.addEventListener('click', handleBackToResults);
}

/**
 * Load analysis results for the current tab
 */
async function loadAnalysisResults(tabId, tabUrl) {
  try {
    // Request analysis results from background script
    const response = await sendMessageToBackground({
      action: 'getAnalysisResults',
      tabId: tabId,
      url: tabUrl
    });
    console.log('Analysis results received:', response);
    
    // Handle analysis results
    if (response.success && response.results) {
      const results = response.results;
      console.log('📊 Processing analysis results:', {
        analysisStatus: results.analysisStatus,
        aiAnalysisCompleted: results.aiAnalysisCompleted,
        found: results.found,
        riskLevel: results.riskLevel
      });
      
      // Check analysis status
      if (results.analysisStatus === 'processing') {
        console.log('⏳ Status: Processing - showing loading state');
        showAnalysisLoadingState(results);
        // Poll for updates every 2 seconds
        setTimeout(() => loadAnalysisResults(tabId, tabUrl), 2000);
        return;
      }
      
      // Show success state for any successful analysis (regardless of aiAnalysisCompleted)
      if (results.analysisStatus === 'success') {
        console.log('✅ Status: Success - showing success state');
        showAnalysisSuccessState(results);
        return;
      }
      
      // Show failure state for any failed analysis
      if (results.analysisStatus === 'failure') {
        console.log('❌ Status: Failure - showing failure state');
        showAnalysisFailureState(results);
        return;
      }
      
      // Legacy support - check if terms were found and detected
      if (results.found) {
        console.log('📋 Legacy: Terms found - checking for full results');
        
        // If we have full analysis results, show them directly
        if (results.riskLevel || results.summary || results.redFlags) {
          console.log('📈 Full results available - displaying analysis results');
          displayAnalysisResults(results);
          return;
        }
        
        // If we only have basic detection, show as success with basic info
        console.log('📝 Basic detection only - showing as success');
        showAnalysisSuccessState({
          ...results,
          analysisStatus: 'success',
          analysisDate: new Date(results.timestamp).toLocaleString(),
          analyzedLinksCount: results.analyzedLinks?.length || 1
        });
        return;
      }
      
      // Check for unsuccessful results (no suitable links found)
      if (results.found === false) {
        console.log('❌ No terms found - showing unsuccessful state');
        showNoTermsState();
        return;
      }
      
      // Fallback: check if results contain found URLs (links detected)
      if (results.foundUrls && results.foundUrls.length > 0) {
        showLinksState(results.foundUrls);
        return;
      }
      
      // If we have some results but no terms found
      displayAnalysisResults(results);
    } else if (response.isScanning) {
      showLoadingState('Analysis in progress...');
      // Poll for updates every 2 seconds
      setTimeout(() => loadAnalysisResults(tabId, tabUrl), 2000);
    } else {
      showNoTermsState();
    }
    
  } catch (error) {
    console.error('Error loading analysis results:', error);
    showError('Failed to load analysis results');
  }
}

/**
 * Convert Markdown-like syntax to HTML.
 * Currently supports bold (**text**) and italic (*text*).
 */
function parseMarkdownToHTML(text) {
  // Strip excessive whitespace first, then handle markdown
  const cleanText = stripExcessiveWhitespace(text);
  
  // Handle bold first (**text**), then italic (*text*)
  return cleanText
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+?)\*/g, '<em>$1</em>');
}

/**
 * Display process updates in the popup
 */
function displayProcessUpdates(updates) {
  console.log('Displaying process updates:', updates);

  const processLogContainer = document.getElementById('processLogContainer');
  if (!processLogContainer) return;

  // Clear existing steps
  processLogContainer.innerHTML = '';

  updates.forEach(update => {
    const stepEl = document.createElement('div');
    stepEl.className = 'process-step';

    // Add status class for styling
    if (update.status.includes('success')) stepEl.classList.add('success');
    else if (update.status.includes('error')) stepEl.classList.add('error');
    else if (update.status.includes('none')) stepEl.classList.add('warning');

    // Choose appropriate icon
    let icon = '🔍';
    if (update.status.includes('success')) icon = '✅';
    else if (update.status.includes('error')) icon = '❌';
    else if (update.status.includes('none')) icon = '⚠️';
    else if (update.status === 'starting') icon = '🚀';
    else if (update.status.includes('strategy')) icon = '🎯';

    const time = new Date(update.timestamp).toLocaleTimeString();

    stepEl.innerHTML = `
      <span class="step-icon">${icon}</span>
      <span class="step-text">${parseMarkdownToHTML(update.message)}</span>
      <span class="step-time">${time}</span>
    `;

    processLogContainer.appendChild(stepEl);
  });

  // Scroll to bottom
  processLogContainer.scrollTop = processLogContainer.scrollHeight;
}

/**
 * Show the process log state
 */
function showProcessLogState() {
  hideAllStates();
  document.getElementById('processLogState').hidden = false;
}

/**
 * Show enhanced links state with detailed information
 */
function showLinksState(urls, linkDetails = null, detectionResults = null) {
  console.log('Showing links state:', urls, linkDetails, detectionResults);
  
  hideAllStates();
  const linksState = document.getElementById('linksState');
  const linksList = document.getElementById('linksList');
  
  if (!linksState || !linksList) return;
  
  // Show the links section
  linksState.style.display = 'block';
  linksState.hidden = false;
  linksState.removeAttribute('hidden');
  
  // Clear existing links
  linksList.innerHTML = '';
  
  // Add detection summary if we have detection results
  if (detectionResults) {
    const summaryEl = document.createElement('div');
    summaryEl.className = 'detection-summary';
    summaryEl.innerHTML = `
      <h4>✅ Terms of Service Detected!</h4>
      <p><strong>Strategy:</strong> ${detectionResults.strategy || 'Unknown'}</p>
      <p><strong>Type:</strong> ${detectionResults.termsType || 'Terms of Service'}</p>
      ${detectionResults.confidence ? `<p><strong>Confidence:</strong> ${detectionResults.confidence}%</p>` : ''}
    `;
    linksList.appendChild(summaryEl);
  }
  
  if (urls && urls.length > 0) {
    // Add links header with count
    const linksHeader = document.createElement('h4');
    linksHeader.textContent = `Found ${urls.length} Terms Links (Ranked by Quality):`;
    linksList.appendChild(linksHeader);
    
    urls.forEach((url, index) => {
      const linkDetail = linkDetails ? linkDetails[index] : null;
      const linkEl = document.createElement('div');
      linkEl.className = 'link-item';
      
      // ENHANCED: Add special styling for best link
      if (linkDetail && linkDetail.isBest) {
        linkEl.classList.add('best-link');
      }
      
      if (linkDetail && linkDetail.quality) {
        linkEl.classList.add(`quality-${linkDetail.quality}`);
      }
      
      linkEl.dataset.url = url;
      linkEl.dataset.rank = linkDetail?.rank || (index + 1);
      
      const linkHeader = document.createElement('div');
      linkHeader.className = 'link-header';
      
      // Add ranking badge
      const rankBadge = document.createElement('span');
      rankBadge.className = 'rank-badge';
      const rank = linkDetail?.rank || (index + 1);
      if (linkDetail && linkDetail.isBest) {
        rankBadge.textContent = '👑 BEST';
        rankBadge.classList.add('best-badge');
      } else {
        rankBadge.textContent = `#${rank}`;
      }
      linkHeader.appendChild(rankBadge);
      // Add quality indicator
      const qualityBadge = document.createElement('span');
      qualityBadge.className = 'quality-badge';
      const quality = linkDetail?.quality || 'unknown';
      qualityBadge.textContent = quality.toUpperCase();
      qualityBadge.classList.add(`quality-${quality}`);
      linkHeader.appendChild(qualityBadge);
      // Add confidence badge
      const confidenceBadge = document.createElement('span');
      confidenceBadge.className = 'confidence-badge';
      const confidence = linkDetail?.confidence != null ? linkDetail.confidence : 0;
      confidenceBadge.textContent = `${confidence}%`;
      linkHeader.appendChild(confidenceBadge);
      
      const linkContent = document.createElement('div');
      linkContent.className = 'link-content';
      
      const linkText = document.createElement('div');
      linkText.className = 'link-text-display';
      linkText.textContent = linkDetail?.text || 'Link';
      
      const linkUrl = document.createElement('a');
      linkUrl.href = url;
      linkUrl.textContent = url;
      linkUrl.target = '_blank';
      linkUrl.className = 'link-url';
      
      linkContent.appendChild(linkText);
      linkContent.appendChild(linkUrl);
      
      if (linkDetail) {
        const linkInfo = document.createElement('div');
        linkInfo.className = 'link-info';
        linkInfo.innerHTML = `
          <span class="confidence-score">Confidence: ${linkDetail.confidence || 0}%</span>
          <span class="link-type">${linkDetail.type || 'terms-general'}</span>
          ${linkDetail.matchingKeywords ? `<span class="keywords">Keywords: ${linkDetail.matchingKeywords.join(', ')}</span>` : ''}
        `;
        linkContent.appendChild(linkInfo);
      }
      
      const analyzeBtn = document.createElement('button');
      analyzeBtn.className = 'analyze-link-btn';
      analyzeBtn.textContent = linkDetail && linkDetail.isBest ? 'Analyze Best Link' : 'Analyze';
      analyzeBtn.onclick = () => analyzeSpecificLink(url);
      
      linkEl.appendChild(linkHeader);
      linkEl.appendChild(linkContent);
      linkEl.appendChild(analyzeBtn);
      linksList.appendChild(linkEl);
    });
    
    // Add a note about ranking
    if (linkDetails && linkDetails.length > 1) {
      const rankingNote = document.createElement('div');
      rankingNote.className = 'ranking-note';
      rankingNote.innerHTML = `
        <p><small>💡 Links are ranked by URL structure, text content, and placement. The "BEST" link is most likely to contain comprehensive terms content.</small></p>
      `;
      linksList.appendChild(rankingNote);
    }
  }
  
  // Update status
  const statusText = document.getElementById('statusText');
  if (statusText) {
    const statusMessage = detectionResults 
      ? `Terms Detected (${detectionResults.strategy})` 
      : `${urls.length} Links Found`;
    statusText.textContent = statusMessage;
  }
  
  // Update status indicator
  updateStatusIndicator(detectionResults ? 'low' : 'medium');
}

function handleShowProcess() {
  showProcessLogState();
}

function handleHideProcess() {
  hideAllStates();
  showNoTermsState(); // Or whatever the previous state was
}

function handleDebugMode() {
  hideAllStates();
  document.getElementById('debugState').hidden = false;
}

function handleExitDebug() {
  hideAllStates();
  showNoTermsState();
}

function handleClearDebug() {
  const debugOutput = document.getElementById('debugOutput');
  if (debugOutput) debugOutput.innerHTML = '';
}

async function handleAnalyzeBestLink() {
  try {
    const linksList = document.getElementById('linksList');
    const selectedUrl = linksList.dataset.selectedUrl;
    
    if (!selectedUrl) {
      // Select first link if none selected
      const firstLink = linksList.querySelector('.link-item');
      if (firstLink) {
        firstLink.click(); // This will set the selected URL
        handleAnalyzeBestLink(); // Recursively call with selection
        return;
      } else {
        showError('No links available to analyze');
        return;
      }
    }
    
    showLoadingState('Analyzing selected link...');
    
    // Trigger analysis of the selected URL
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    chrome.tabs.sendMessage(tab.id, {
      action: 'analyzeSpecificUrl',
      url: selectedUrl
    });
    
    // Wait for results
    setTimeout(() => {
      const [currentTab] = chrome.tabs.query({ active: true, currentWindow: true });
      loadAnalysisResults(currentTab.id, currentTab.url);
    }, 3000);
    
  } catch (error) {
    console.error('Error analyzing best link:', error);
    showError('Failed to analyze selected link');
  }
}

async function handleAnalyzeAllLinks() {
  // Implementation for analyzing all found links
  showLoadingState('Analyzing all found links...');
  // TODO: Implement comprehensive analysis
}

async function handleTestStrategy(strategy) {
  const debugOutput = document.getElementById('debugOutput');
  if (!debugOutput) return;
  
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    
    debugOutput.innerHTML += `\n> Testing strategy ${strategy}...\n`;
    debugOutput.scrollTop = debugOutput.scrollHeight;
    
    // Send test message to content script
    const response = await new Promise((resolve) => {
      chrome.tabs.sendMessage(tab.id, {
        action: 'testStrategy',
        strategy: strategy
      }, resolve);
    });
    
    debugOutput.innerHTML += `Result: ${JSON.stringify(response, null, 2)}\n`;
    debugOutput.scrollTop = debugOutput.scrollHeight;
    
  } catch (error) {
    debugOutput.innerHTML += `Error: ${error.message}\n`;
    debugOutput.scrollTop = debugOutput.scrollHeight;
  }
}
function displayAnalysisResults(results) {
  console.log('Displaying analysis results:', results);
  
  hideAllStates();
  
  const analysisResults = document.getElementById('analysisResults');
  if (!analysisResults) {
    console.error('Analysis results container not found');
    return;
  }
  
  analysisResults.style.display = 'block';
  // trigger CSS fade-in transition
  analysisResults.classList.add('show');
  
  // Update status indicator
  updateStatusIndicator(results.riskLevel || 'medium');
  
  // Update risk summary
  updateRiskSummary(results);
  
  // Update red flags
  updateRedFlags(results.redFlags || []);
  
  // Update positive aspects if available
  if (results.positiveAspects && results.positiveAspects.length > 0) {
    updatePositiveAspects(results.positiveAspects);
  }
  
  // Update data collection info
  if (results.dataCollection) {
    updateDataCollection(results.dataCollection);
  }
  
  // Update recommendations
  updateRecommendations(results.recommendations || []);
  
  // Update source info
  updateSourceInfo(results);
}

/**
 * Update the status indicator in the header
 */
function updateStatusIndicator(riskLevel) {
  const statusIndicator = document.getElementById('statusIndicator');
  const statusText = document.getElementById('statusText');
  
  if (statusIndicator && statusText) {
    statusIndicator.className = `status-indicator ${riskLevel}-risk`;
    
    const statusMessages = {
      'low': 'Low Risk',
      'medium': 'Medium Risk',
      'high': 'High Risk'
    };
    
    statusText.textContent = statusMessages[riskLevel] || 'Analyzed';
  }
}

/**
 * Update the risk summary section
 */
function updateRiskSummary(results) {
  const riskBadge = document.getElementById('riskBadge');
  const riskScore = document.getElementById('riskScore');
  const summaryText = document.getElementById('summaryText');
  
  if (riskBadge) {
    riskBadge.textContent = (results.riskLevel || 'medium').toUpperCase();
    riskBadge.className = `risk-badge ${results.riskLevel || 'medium'}`;
  }
  
  if (riskScore && results.overallScore) {
    riskScore.textContent = `${results.overallScore}/100`;
  }
  
  if (summaryText) {
    summaryText.innerHTML = parseMarkdownToHTML(results.summary || 'Terms analysis completed.');
  }
}

/**
 * Update the red flags section
 */
function updateRedFlags(redFlags) {
  const redFlagsList = document.getElementById('redFlagsList');
  const redFlagsSection = document.getElementById('redFlagsSection');
  
  if (!redFlagsList) return;
  
  redFlagsList.innerHTML = '';
  
  if (redFlags.length === 0) {
    if (redFlagsSection) redFlagsSection.style.display = 'none';
    return;
  }
  
  if (redFlagsSection) redFlagsSection.style.display = 'block';
  
  redFlags.forEach(flag => {
    const flagElement = document.createElement('div');
    flagElement.className = `red-flag-item ${flag.severity || 'medium'}-severity`;
    
    flagElement.innerHTML = `
      <div class="red-flag-title">
        ${flag.title || 'Potential Concern'}
        <span class="severity-badge ${flag.severity || 'medium'}">${(flag.severity || 'medium').toUpperCase()}</span>
      </div>
      <div class="red-flag-description">${parseMarkdownToHTML(flag.description || 'No description available')}</div>
      ${flag.quote ? `<div class="red-flag-quote">"${parseMarkdownToHTML(flag.quote)}"</div>` : ''}
    `;
    
    redFlagsList.appendChild(flagElement);
  });
}

/**
 * Update the recommendations section
 */
function updateRecommendations(recommendations) {
  const recommendationsList = document.getElementById('recommendationsList');
  
  if (!recommendationsList) return;
  
  recommendationsList.innerHTML = '';
  
  recommendations.forEach(recommendation => {
    const listItem = document.createElement('li');
    listItem.innerHTML = parseMarkdownToHTML(recommendation);
    recommendationsList.appendChild(listItem);
  });
}

/**
 * Update the source information section
 */
function updateSourceInfo(results) {
  const sourceUrl = document.getElementById('sourceUrl');
  const analysisDate = document.getElementById('analysisDate');
  const contentLength = document.getElementById('contentLength');
  
  if (sourceUrl) {
    // 🔧 FIX: Use sourceUrl (actual terms page) instead of url (current page)
    const termsUrl = results.sourceUrl || results.url || '#';    // Where terms were found
    const currentPageUrl = results.url || window.location.href; // Where user is browsing
    
    // 🔍 DEBUG: Show source URL processing for testing
    console.log('🎨 UI SOURCE URL DEBUG:', {
      'Terms Source URL (sourceUrl)': results.sourceUrl,
      'Current Page URL (url)': results.url,
      'Window Location': window.location.href,
      'Final Terms URL': termsUrl,
      'Final Current URL': currentPageUrl,
      'Is Different Page': !!(results.sourceUrl && results.sourceUrl !== currentPageUrl),
      'Strategy': results.strategy,
      'Method': results.method,
      'Display Class': results.sourceUrl && results.sourceUrl !== currentPageUrl ? 'terms-page' : 'current-page'
    });
    
    sourceUrl.href = termsUrl;
    
    // 🎨 ENHANCED: Better visual indication of source
    if (results.sourceUrl && results.sourceUrl !== currentPageUrl) {
      // Different URL - show it's from a terms page with visual indicator
      try {
        const urlObj = new URL(termsUrl);
        const pathDisplay = urlObj.pathname === '/' ? urlObj.hostname : urlObj.pathname;
        sourceUrl.innerHTML = `📄 ${results.termsType || 'Terms'} <span class="source-path">(${pathDisplay})</span>`;
        sourceUrl.className = 'source-link terms-page';
        sourceUrl.title = `Terms found on dedicated page: ${termsUrl}`;
      } catch (e) {
        sourceUrl.textContent = `📄 ${results.termsType || 'Terms'}`;
        sourceUrl.className = 'source-link terms-page';
        sourceUrl.title = `Terms analyzed from: ${termsUrl}`;
      }
    } else {
      // Same page or no specific source URL
      sourceUrl.innerHTML = `📋 ${results.termsType || 'Terms'} <span class="source-path">(Current Page)</span>`;
      sourceUrl.className = 'source-link current-page';
      sourceUrl.title = `Terms found on current page: ${termsUrl}`;
    }
  }
  
  if (analysisDate) {
    const date = results.analysisDate ? new Date(results.analysisDate).toLocaleString() : 'Unknown';
    analysisDate.textContent = `Analyzed ${date}`;
  }
  
  if (contentLength) {
    contentLength.textContent = results.contentLength ? `• ${results.contentLength} characters` : '';
  }
}

/**
 * Show loading state
 */
function showLoadingState(message = 'Analyzing Terms of Service...') {
  hideAllStates();
  const loadingState = document.getElementById('loadingState');
  if (loadingState) {
    loadingState.style.display = 'block';
    const loadingText = loadingState.querySelector('h3');
    if (loadingText) loadingText.textContent = message;
  }
  
  const statusText = document.getElementById('statusText');
  if (statusText) statusText.textContent = 'Analyzing...';
  // disable buttons while loading
  const controls = document.querySelectorAll('.controls button, .actions button');
  controls.forEach(b => b.setAttribute('disabled','disabled'));
}

/**
 * Show no terms found state
 */
function showNoTermsState() {
  hideAllStates();
  const noTermsState = document.getElementById('noTermsState');
  if (noTermsState) {
    noTermsState.style.display = 'block';
  }
  
  const statusText = document.getElementById('statusText');
  if (statusText) statusText.textContent = 'No Terms Found';
  
  // Update the message to be more specific about no suitable links
  const messageP = noTermsState?.querySelector('p.muted');
  if (messageP) {
    messageP.textContent = 'We couldn\'t find any Terms of Service or Privacy Policy links on this page. This saves AI credits by not performing unnecessary analysis.';
  }
}

/**
 * Show terms detected with links
 */
function showTermsDetectedWithLinks(results) {
  console.log('Showing terms detected with links:', results);
  hideAllStates();
  
  // ENHANCED: Use ranked links if available
  const linksToShow = results.rankedLinks || results.foundUrls;
  const bestLink = results.bestLink;
  
  // Show the links state with ranked information
  showLinksState(results.foundUrls, linksToShow, results);
  
  // Update status to show terms were detected with best link info
  const statusText = document.getElementById('statusText');
  if (statusText) {
    const bestLinkInfo = bestLink ? ` - Best: "${bestLink.text}" (${bestLink.confidence}%)` : '';
    statusText.textContent = `${results.foundUrls.length} Terms Links Found${bestLinkInfo}`;
  }
  
  // Update status indicator to show success
  updateStatusIndicator('low');
}

/**
 * Show basic terms detection (when we detected terms but don't have specific URLs)
 */
function showTermsDetectedBasic(results) {
  console.log('Showing basic terms detection:', results);
  hideAllStates();
  
  // Create a simple display for basic detection
  const container = document.createElement('div');
  container.className = 'terms-detected-basic';
  
  // 🔧 FIX: Show actual terms source URL, not current page
  const termsPageUrl = results.sourceUrl || results.url || 'Current Page';  // Where terms were found
  const currentPageUrl = results.url || window.location.href;               // Where user is browsing
  
  console.log('🔍 DEBUG: Basic Detection URLs:', {
    'Current Page (where user is)': currentPageUrl,
    'Terms Page (where terms found)': termsPageUrl,
    'results.url': results.url,
    'results.sourceUrl': results.sourceUrl
  });
  
  // Create enhanced source display
  let sourceDisplay;
  if (termsPageUrl !== currentPageUrl && termsPageUrl !== 'Current Page') {
    try {
      const currentUrlObj = new URL(currentPageUrl);
      const termsUrlObj = new URL(termsPageUrl);
      const currentPathDisplay = currentUrlObj.pathname === '/' ? currentUrlObj.hostname : `${currentUrlObj.hostname}${currentUrlObj.pathname}`;
      const termsPathDisplay = termsUrlObj.pathname === '/' ? termsUrlObj.hostname : `${termsUrlObj.hostname}${termsUrlObj.pathname}`;
      
      sourceDisplay = `<strong>Current Page:</strong> <a href="${currentPageUrl}" target="_blank">${currentUrlObj.hostname}${currentPathDisplay}</a><br>
                      <strong>Terms Page:</strong> <a href="${termsPageUrl}" target="_blank">${termsUrlObj.hostname}${termsPathDisplay}</a>`;
    } catch (e) {
      sourceDisplay = `<strong>Current Page:</strong> ${currentPageUrl}<br>
                      <strong>Terms Page:</strong> <a href="${termsPageUrl}" target="_blank">${termsPageUrl}</a>`;
    }
  } else {
    sourceDisplay = `<strong>Source:</strong> ${termsPageUrl}`;
  }
  
  container.innerHTML = `
    <div class="detection-info">
      <h3>✅ Terms of Service Detected!</h3>
      <p><strong>Detection Method:</strong> ${results.strategy || 'Content Analysis'}</p>
      <p>${sourceDisplay}</p>
      <p><strong>Type:</strong> ${results.termsType || 'Terms of Service'}</p>
      ${results.confidence ? `<p><strong>Confidence:</strong> ${results.confidence}%</p>` : ''}
      ${results.extractionMethod ? `<p><strong>Method:</strong> ${results.extractionMethod}</p>` : ''}
    </div>
    <div class="content-preview">
      <h4>Content Preview:</h4>
      <p>${results.content ? stripExcessiveWhitespace(results.content).substring(0, 200) + '...' : 'Terms content detected on this page.'}</p>
    </div>
  `;
  
  // Find a good place to show this
  const analysisResults = document.getElementById('analysisResults');
  if (analysisResults) {
    analysisResults.innerHTML = '';
    analysisResults.appendChild(container);
    analysisResults.style.display = 'block';
  }
  
  // Update status
  const statusText = document.getElementById('statusText');
  if (statusText) {
    statusText.textContent = `Terms Detected (${results.strategy || 'detected'})`;
  }
  
  // Update status indicator to show success
  updateStatusIndicator('low');
}

/**
 * Show error state
 */
function showError(message) {
  hideAllStates();
  const errorState = document.getElementById('errorState');
  const errorMessage = document.getElementById('errorMessage');
  
  if (errorState) errorState.style.display = 'block';
  if (errorMessage) errorMessage.textContent = message;
  
  const statusText = document.getElementById('statusText');
  if (statusText) statusText.textContent = 'Error';
}

/**
 * Update the status indicator and text
 */
function updateStatus(status, message) {
  const statusIndicator = document.getElementById('statusIndicator');
  const statusText = document.getElementById('statusText');
  
  if (statusIndicator) {
    statusIndicator.className = 'status-indicator';
    if (status.toLowerCase().includes('found') || status.toLowerCase().includes('success')) {
      statusIndicator.classList.add('low-risk');
    } else if (status.toLowerCase().includes('error')) {
      statusIndicator.classList.add('high-risk');
    } else {
      statusIndicator.classList.add('medium-risk');
    }
  }
  
  if (statusText) {
    statusText.textContent = message || status;
  }
}

/**
 * Hide all state containers - REMOVED DUPLICATE
 * Using the complete version at the end of the file
 */

/**
 * Handle refresh button click
 */
async function handleRefresh() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab) {
    // Show loading immediately
    showLoadingState('Refreshing analysis...');

    // Request fresh analysis
    await sendMessageToBackground({
      action: 'requestAnalysis',
      tabId: tab.id,
      url: tab.url
    });

    // Reload results after a short delay to allow background to start
    setTimeout(() => loadAnalysisResults(tab.id, tab.url), 1000);
  }
}

/**
 * Handle manual analyze button click
 */
async function handleManualAnalyze() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab) {
    showLoadingState('Forcing analysis of current page...');
    
    await sendMessageToBackground({
      action: 'forceAnalysis',
      tabId: tab.id,
      url: tab.url
    });
    
    setTimeout(() => loadAnalysisResults(tab.id, tab.url), 2000);
  }
}

/**
 * Handle retry button click
 */
async function handleRetry() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab) {
    showLoadingState('Retrying analysis...');
    await loadAnalysisResults(tab.id, tab.url);
  }
}

/**
 * Send message to background script
 */
async function sendMessageToBackground(message) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(message, response => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
      } else {
        resolve(response || {});
      }
    });
  });
}

/**
 * Update positive aspects section
 */
function updatePositiveAspects(items) {
  const container = document.getElementById('positiveAspectsList');
  const section = document.getElementById('positiveSection');
  if (!container) return;
  container.innerHTML = '';
  if (!items || items.length === 0) {
    if (section) section.hidden = true;
    return;
  }
  if (section) section.hidden = false;

  items.forEach(item => {
    const el = document.createElement('div');
    el.className = 'positive-item';
    el.innerHTML = `<div class="category">${parseMarkdownToHTML(item.category || '')}</div><div class="description">${parseMarkdownToHTML(item.description || '')}</div>`;
    container.appendChild(el);
  });
}

/**
 * Update data collection section
 */
function updateDataCollection(data) {
  const section = document.getElementById('dataSection');
  if (!section || !data) return;
  section.hidden = false;
  const scope = document.getElementById('dataScope');
  const third = document.getElementById('thirdPartySharing');
  const control = document.getElementById('userControl');
  const details = document.getElementById('dataDetails');

  if (scope) scope.textContent = `Scope: ${data.scope || 'unclear'}`;
  if (third) third.textContent = `Third-party sharing: ${data.thirdPartySharing || 'unclear'}`;
  if (control) control.textContent = `User control: ${data.userControl || 'unclear'}`;
  if (details) details.textContent = data.details || '';
}

// Handle analyzing the first detected link
function handleAnalyzeLink(url) {
  // Open the link in a new tab and close popup
  chrome.tabs.create({ url: url });
  window.close();
}

// ===== NEW ANALYSIS WORKFLOW FUNCTIONS =====

/**
 * Show analysis loading state with progress indicators
 */
function showAnalysisLoadingState(results) {
  hideAllStates();
  
  const loadingState = document.getElementById('loadingState');
  const linkSearchStep = document.getElementById('linkSearchStep');
  const aiAnalysisStep = document.getElementById('aiAnalysisStep');
  const foundLinksInfo = document.getElementById('foundLinksInfo');
  const foundLinksCount = document.getElementById('foundLinksCount');
  const aiAnalysisStatus = document.getElementById('aiAnalysisStatus');
  
  if (loadingState) {
    loadingState.hidden = false;
    loadingState.style.display = 'flex'; // Explicitly set display style
    
    // Show link search as completed if we have links
    if (results.analyzedLinks && results.analyzedLinks.length > 0) {
      linkSearchStep.classList.add('completed');
      aiAnalysisStep.hidden = false;
      
      foundLinksInfo.hidden = false;
      foundLinksCount.textContent = results.analyzedLinks.length;
      
      if (aiAnalysisStatus) {
        aiAnalysisStatus.textContent = `Analyzing ${results.analyzedLinks.length} detected links...`;
      }
    }
  }
  
  updateStatusIndicator('scanning', 'Analysis in progress...');
}

/**
 * Show analysis success state
 */
function showAnalysisSuccessState(results) {
  console.log('🟢 Showing analysis success state:', results);
  hideAllStates();
  
  const successState = document.getElementById('analysisSuccessState');
  const analyzedLinksCount = document.getElementById('analyzedLinksCount');
  const analysisDate = document.getElementById('analysisDate');
  
  if (successState) {
    successState.hidden = false;
    successState.style.display = 'flex'; // Explicitly set display style
    console.log('✅ Success state element found and shown');
    console.log('   - Hidden attribute:', successState.hidden);
    console.log('   - Display style:', successState.style.display);
    console.log('   - Computed style:', window.getComputedStyle(successState).display);
    
    if (analyzedLinksCount) {
      analyzedLinksCount.textContent = results.analyzedLinksCount || results.analyzedLinks?.length || 1;
    }
    
    if (analysisDate) {
      analysisDate.textContent = results.analysisDate || new Date(results.timestamp).toLocaleString();
    }
  } else {
    console.error('❌ Success state element not found!');
  }
  
  // Store results for detailed view
  window.currentAnalysisResults = results;
  
  updateStatusIndicator('success', 'Analysis complete');
}

/**
 * Show analysis failure state
 */
function showAnalysisFailureState(results) {
  console.log('🔴 Showing analysis failure state:', results);
  hideAllStates();
  
  const failureState = document.getElementById('analysisFailureState');
  const failureReason = document.getElementById('failureReason');
  const failureLinksCount = document.getElementById('failureLinksCount');
  const failureTime = document.getElementById('failureTime');
  const showFailureLinksBtn = document.getElementById('showFailureLinksBtn');
  
  if (failureState) {
    failureState.hidden = false;
    failureState.style.display = 'flex'; // Explicitly set display style
    console.log('✅ Failure state element found and shown');
    
    if (failureReason) {
      failureReason.textContent = results.failureReason || results.analysisError || 'Analysis failed';
    }
    
    if (failureLinksCount) {
      failureLinksCount.textContent = results.failureLinksCount || results.analyzedLinks?.length || 0;
    }
    
    if (failureTime) {
      failureTime.textContent = results.failureTime || new Date(results.timestamp).toLocaleString();
    }
    
    // Show links button if we have detected links
    if (showFailureLinksBtn && results.analyzedLinks && results.analyzedLinks.length > 0) {
      showFailureLinksBtn.hidden = false;
    }
  } else {
    console.error('❌ Failure state element not found!');
  }
  
  // Store results for showing links if available
  window.currentAnalysisResults = results;
  
  updateStatusIndicator('error', 'Analysis failed');
}

/**
 * Handle "Show Analysis" button click
 */
function handleShowAnalysis() {
  console.log('🔍 Show Analysis button clicked');
  console.log('📊 Current analysis results:', window.currentAnalysisResults);
  
  if (window.currentAnalysisResults) {
    console.log('✅ Analysis data available, showing detailed state');
    showDetailedAnalysisState(window.currentAnalysisResults);
  } else {
    console.error('❌ No analysis results available');
    // Show error message to user
    showError('No analysis results available. Please run analysis first.');
  }
}

/**
 * Handle "Show TOS and Privacy Policy Links" button click
 */
function handleShowDetectedLinks() {
  if (window.currentAnalysisResults) {
    showDetectedLinksState(window.currentAnalysisResults);
  }
}

/**
 * Handle "Retry Analysis" button click
 */
async function handleRetryAnalysis() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab) {
    // Clear existing results and request new analysis
    try {
      await sendMessageToBackground({
        action: 'forceAnalysis',
        tabId: tab.id,
        url: tab.url
      });
      
      // Show loading state immediately
      showAnalysisLoadingState({});
      
      // Start polling for results
      setTimeout(() => loadAnalysisResults(tab.id, tab.url), 1000);
    } catch (error) {
      console.error('Error retrying analysis:', error);
      showError('Failed to retry analysis');
    }
  }
}

/**
 * Handle "Show Found Links" button click from failure state
 */
function handleShowFailureLinks() {
  if (window.currentAnalysisResults) {
    showDetectedLinksState(window.currentAnalysisResults);
  }
}

/**
 * Handle back to results button clicks
 */
function handleBackToResults() {
  if (window.currentAnalysisResults) {
    if (window.currentAnalysisResults.analysisStatus === 'success') {
      showAnalysisSuccessState(window.currentAnalysisResults);
    } else {
      showAnalysisFailureState(window.currentAnalysisResults);
    }
  }
}

/**
 * Show detailed analysis state
 */
function showDetailedAnalysisState(results) {
  console.log('📋 Showing detailed analysis state with data:', results);
  hideAllStates();
  
  const detailedState = document.getElementById('detailedAnalysisState');
  
  if (detailedState && results) {
    detailedState.hidden = false;
    detailedState.style.display = 'flex'; // Explicitly set display style
    console.log('✅ Detailed analysis state shown');
    console.log('   - Risk Level:', results.riskLevel);
    console.log('   - Summary:', results.summary);
    console.log('   - Red Flags:', results.redFlags);
    
    // Update risk badge and summary
    updateElement('detailedRiskBadge', results.riskLevel?.toUpperCase() || 'UNKNOWN');
    updateElement('detailedRiskScore', results.riskScore || '-');
    updateElement('detailedSummary', results.summary || 'No analysis summary available', true);
    
    // Update red flags
    const redFlagsList = document.getElementById('detailedRedFlagsList');
    if (redFlagsList) {
      redFlagsList.innerHTML = '';
      if (results.redFlags && results.redFlags.length > 0) {
        results.redFlags.forEach(flag => {
          const flagDiv = document.createElement('div');
          flagDiv.className = 'flag';
          flagDiv.innerHTML = parseMarkdownToHTML(flag);
          redFlagsList.appendChild(flagDiv);
        });
      } else {
        redFlagsList.innerHTML = '<p class="muted">No significant red flags detected</p>';
      }
    }
    
    // Update recommendations
    const recommendationsList = document.getElementById('detailedRecommendationsList');
    if (recommendationsList) {
      recommendationsList.innerHTML = '';
      if (results.recommendations && results.recommendations.length > 0) {
        results.recommendations.forEach(rec => {
          const li = document.createElement('li');
          li.innerHTML = parseMarkdownToHTML(rec);
          recommendationsList.appendChild(li);
        });
      } else {
        const li = document.createElement('li');
        li.textContent = 'Review the terms carefully before agreeing';
        recommendationsList.appendChild(li);
      }
    }
    
    // Update source information with enhanced display showing both current and terms pages
    const termsPageUrl = results.sourceUrl || results.url || 'Unknown';  // Where terms were found
    const currentPageUrl = results.url || window.location.href;          // Where user is browsing
    
    console.log('🔍 DEBUG: URL Assignment Check:', {
      'results.url (current page)': results.url,
      'results.sourceUrl (terms page)': results.sourceUrl, 
      'Assigned currentPageUrl': currentPageUrl,
      'Assigned termsPageUrl': termsPageUrl
    });
    
    // Update Current Page URL (where user is browsing)
    const currentPageElement = document.getElementById('detailedCurrentPageUrl');
    if (currentPageElement) {
      currentPageElement.href = currentPageUrl;
      try {
        const currentUrlObj = new URL(currentPageUrl);
        const currentPathDisplay = currentUrlObj.pathname === '/' ? currentUrlObj.hostname : `${currentUrlObj.hostname}${currentUrlObj.pathname}`;
        currentPageElement.textContent = currentPathDisplay;
        currentPageElement.className = 'info-value source-current-page';
      } catch (e) {
        currentPageElement.textContent = currentPageUrl;
      }
    }
    
    // Update Terms Page URL (where terms content was found)
    const sourceUrlElement = document.getElementById('detailedSourceUrl');
    if (sourceUrlElement && termsPageUrl !== 'Unknown') {
      sourceUrlElement.href = termsPageUrl;
      
      // Show different styling and content based on whether terms are on different page
      if (results.sourceUrl && results.sourceUrl !== currentPageUrl) {
        try {
          const urlObj = new URL(termsPageUrl);
          const pathDisplay = urlObj.pathname === '/' ? urlObj.hostname : `${urlObj.hostname}${urlObj.pathname}`;
          sourceUrlElement.textContent = pathDisplay;
          sourceUrlElement.className = 'info-value source-terms-page';
        } catch (e) {
          sourceUrlElement.textContent = termsPageUrl;
          sourceUrlElement.className = 'info-value source-terms-page';
        }
      } else {
        sourceUrlElement.textContent = '📋 Same as current page';
        sourceUrlElement.className = 'info-value source-same-page';
        sourceUrlElement.href = currentPageUrl;
      }
    } else {
      updateElement('detailedSourceUrl', termsPageUrl);
    }
    
    updateElement('detailedAnalysisDate', results.analysisDate || new Date(results.timestamp).toLocaleString());
    updateElement('detailedContentLength', results.content ? `${results.content.length} characters` : 'Unknown');
    
    // Set risk badge class
    const riskBadge = document.getElementById('detailedRiskBadge');
    if (riskBadge && results.riskLevel) {
      riskBadge.className = `risk-badge ${results.riskLevel}-risk`;
    }
  } else {
    console.error('❌ Cannot show detailed analysis:', {
      detailedState: !!detailedState,
      results: !!results,
      detailedStateFound: document.getElementById('detailedAnalysisState') !== null
    });
    showError('Unable to display analysis details. Please try again.');
  }
}

/**
 * Show detected links state
 */
function showDetectedLinksState(results) {
  hideAllStates();

  const linksState = document.getElementById('detectedLinksState');
  const totalLinksFound = document.getElementById('totalLinksFound');
  const analyzedLinksCount = document.getElementById('analyzedLinksCount');
  const detectedLinksList = document.getElementById('detectedLinksList');

  if (!linksState || !totalLinksFound || !analyzedLinksCount || !detectedLinksList) return;

  linksState.hidden = false;
  linksState.style.display = 'flex';

  // Gather all possible links
  let links = [];
  if (Array.isArray(results.analyzedLinks) && results.analyzedLinks.length > 0) {
    links = results.analyzedLinks;
  } else if (Array.isArray(results.foundUrls) && results.foundUrls.length > 0) {
    links = results.foundUrls;
  } else if (Array.isArray(results.rankedLinks) && results.rankedLinks.length > 0) {
    links = results.rankedLinks;
  }

  // Normalize all links to objects with url and confidence
  links = links.map(link => {
    if (typeof link === 'string') return { url: link, confidence: null };
    return link;
  });

  // Sort by confidence descending (if available)
  links.sort((a, b) => {
    const confA = typeof a.confidence === 'number' ? a.confidence : -1;
    const confB = typeof b.confidence === 'number' ? b.confidence : -1;
    return confB - confA;
  });

  totalLinksFound.textContent = links.length;
  // Show the number of links currently displayed (ranked and sorted)
  let count = links.length;
  // Fallback: if links is empty but results has a single link object, show 1
  if (count === 0 && (results.analyzedLinks || results.foundUrls || results.rankedLinks)) {
    if (Array.isArray(results.analyzedLinks) && results.analyzedLinks.length === 1) count = 1;
    else if (Array.isArray(results.foundUrls) && results.foundUrls.length === 1) count = 1;
    else if (Array.isArray(results.rankedLinks) && results.rankedLinks.length === 1) count = 1;
  }
  analyzedLinksCount.textContent = count;

  detectedLinksList.innerHTML = '';
  if (links.length > 0) {
    links.forEach((linkObj, index) => {
      const card = document.createElement('div');
      card.className = 'link-card';
      card.innerHTML = `
        <div class="link-header">
          <span class="rank-badge">#${index + 1}</span>
          <span class="confidence-badge">${linkObj.confidence != null ? linkObj.confidence + '%' : ''}</span>
        </div>
        <div class="link-url"><a href="${linkObj.url || linkObj.href || '#'}" target="_blank">${linkObj.url || linkObj.href || `Link ${index + 1}`}</a></div>
      `;
      detectedLinksList.appendChild(card);
    });
  } else {
    detectedLinksList.innerHTML = '<p class="muted">No links detected</p>';
  }
}

/**
 * Create a link card for the detected links display
 */
function createLinkCard(link, index) {
  const card = document.createElement('div');
  card.className = 'link-card';
  
  const linkData = typeof link === 'string' ? { url: link, text: 'Link ' + index } : link;
  
  card.innerHTML = `
    <div class="link-header">
      <h4 class="link-title">${linkData.text || linkData.href || `Link ${index}`}</h4>
      <div class="link-confidence ${(linkData.quality || 'unknown').toLowerCase()}">${linkData.confidence || 0}%</div>
    </div>
    <div class="link-url">${linkData.href || linkData.url || linkData}</div>
    <div class="link-type">${linkData.type || 'Unknown'}</div>
  `;
  
  return card;
}

/**
 * Update status indicator
 */
function updateStatusIndicator(status, text) {
  const indicator = document.getElementById('statusIndicator');
  const statusText = document.getElementById('statusText');
  
  if (indicator) {
    indicator.className = `status-indicator ${status === 'success' ? 'low' : status === 'scanning' ? 'medium' : 'high'}-risk`;
  }
  
  if (statusText) {
    statusText.textContent = text;
  }
}

/**
 * Update an element's text content safely
 */
function updateElement(id, content, useHTML = false) {
  const element = document.getElementById(id);
  if (element) {
    if (useHTML) {
      element.innerHTML = parseMarkdownToHTML(content);
    } else {
      element.textContent = content;
    }
  }
}

/**
 * Hide all state sections
 */
function hideAllStates() {
  console.log('🫥 Hiding all states');
  const states = [
    'loadingState', 'analysisSuccessState', 'analysisFailureState',
    'detailedAnalysisState', 'detectedLinksState', 'noTermsState',
    'errorState', 'analysisResults', 'linksState', 'debugState',
    'processLogState'
  ];
  
  states.forEach(stateId => {
    const element = document.getElementById(stateId);
    if (element) {
      element.hidden = true;
      element.style.display = 'none'; // Explicitly set display to none
      console.log(`  ✓ Hidden: ${stateId}`);
    } else {
      console.log(`  ⚠️ Element not found: ${stateId}`);
    }
  });
}