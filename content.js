/**
 * Termily Content Script - Fixed Version
 * 
 * This content script runs on all web pages to:
 * 1. Scan for Terms of Service and Privacy Policy links
 * 2. Extract content from terms pages when possible
 * 3. Communicate findings back to the background script
 */

(function() {
  'use strict';
  
  // Initialize debug logger for content script
  let debugLogger;
  try {
    // Create a simple debug logger since we can't import modules in content scripts
    debugLogger = {
      context: 'content',
      startTime: Date.now(),
      
      log(level, message, data) {
        const elapsed = Date.now() - this.startTime;
        const contextPrefix = `[CONTENT]`;
        const timePrefix = `[+${elapsed}ms]`;
        const fullMessage = `${contextPrefix} ${timePrefix} ${message}`;
        
        switch (level.toLowerCase()) {
          case 'error':
            console.error(fullMessage, data || '');
            break;
          case 'warn':
            console.warn(fullMessage, data || '');
            break;
          case 'info':
            console.info(fullMessage, data || '');
            break;
          default:
            console.log(fullMessage, data || '');
        }
      },
      
      debug(message, data) { this.log('debug', message, data); },
      info(message, data) { this.log('info', message, data); },
      warn(message, data) { this.log('warn', message, data); },
      error(message, data) { this.log('error', message, data); },
      
      trackMessage(action, direction, data) {
        const icon = direction === 'send' ? '📤' : '📥';
        this.debug(`${icon} Message ${direction}: ${action}`, data);
      },
      
      trackAnalysisStage(stage, status, details) {
        const icons = {
          starting: '🚀',
          progress: '⚡',
          success: '✅',
          warning: '⚠️',
          error: '❌'
        };
        
        const icon = icons[status] || '🔍';
        this.info(`${icon} Analysis Stage: ${stage} [${status.toUpperCase()}]`, details);
      }
    };
    
    debugLogger.info('🚀 Content script debug logger initialized');
  } catch (error) {
    console.error('Failed to initialize debug logger in content script:', error);
    debugLogger = {
      debug: console.log,
      info: console.info,
      warn: console.warn,
      error: console.error,
      trackMessage: () => {},
      trackAnalysisStage: () => {}
    };
  }
  
  // Utility to download text to a file - REMOVED as requested
  // function downloadContentFile(filename, content) { ... }

  // Debug Viewer - Opens detailed analysis in a new tab
  function openDebugViewer(debugData) {
    const debugWindow = window.open('', '_blank');
    debugWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Termily Debug Analysis - ${new Date().toLocaleTimeString()}</title>
        <style>
          body { font-family: 'Segoe UI', Arial, sans-serif; margin: 20px; background: #f5f5f5; }
          .container { max-width: 1200px; margin: 0 auto; background: white; padding: 20px; border-radius: 8px; box-shadow: 0 2px 10px rgba(0,0,0,0.1); }
          h1, h2, h3 { color: #2c3e50; border-bottom: 2px solid #3498db; padding-bottom: 10px; }
          .section { margin: 20px 0; padding: 15px; background: #f8f9fa; border-left: 4px solid #3498db; }
          .link-item { margin: 10px 0; padding: 10px; background: #e8f4fd; border-radius: 5px; border: 1px solid #bee5eb; }
          .best-link { background: #d4edda !important; border-color: #c3e6cb !important; }
          .content-preview { max-height: 300px; overflow-y: auto; background: #f8f9fa; padding: 15px; border-radius: 5px; font-family: monospace; white-space: pre-wrap; font-size: 12px; line-height: 1.4; }
          .full-content { max-height: 500px; overflow-y: auto; background: #fff3cd; padding: 15px; border-radius: 5px; font-family: monospace; white-space: pre-wrap; font-size: 11px; line-height: 1.3; border: 1px solid #ffeaa7; }
          .ranking { font-weight: bold; color: #e74c3c; }
          .confidence { font-weight: bold; color: #27ae60; }
          .url { font-family: monospace; background: #e9ecef; padding: 2px 6px; border-radius: 3px; }
          .step { margin: 10px 0; padding: 10px; background: #fff3cd; border-left: 4px solid #ffc107; }
          .ai-prompt { background: #f0f8ff; border: 1px solid #b0d4f1; }
          table { width: 100%; border-collapse: collapse; margin: 10px 0; }
          th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
          th { background: #f2f2f2; }
          .highlight { background-color: #ffeb3b; padding: 2px 4px; }
        </style>
      </head>
      <body>
        <div class="container">
          <h1>🔍 Termily Debug Analysis Report</h1>
          <div id="debug-content"></div>
        </div>
        <script>
          const debugData = ${JSON.stringify(debugData, null, 2)};
          console.log('Debug Data:', debugData);
        </script>
      </body>
      </html>
    `);
    debugWindow.document.close();
    return debugWindow;
  }

  // Global debug data collector
  let globalDebugData = {
    timestamp: new Date().toISOString(),
    currentUrl: window.location.href,
    steps: [],
    links: [],
    contentSamples: {},
    aiInput: null,
    finalAnalysis: null
  };

  // Function to populate and show debug viewer with full content
  function openDebugViewerWithContent() {
    const debugWindow = openDebugViewer(globalDebugData);
    
    // Wait for the window to load, then populate it
    setTimeout(() => {
      const debugContent = debugWindow.document.getElementById('debug-content');
      if (debugContent) {
        debugContent.innerHTML = `
          <h2>📊 Analysis Overview</h2>
          <div class="section">
            <p><strong>Current URL:</strong> <span class="url">${globalDebugData.currentUrl}</span></p>
            <p><strong>Analysis Time:</strong> ${new Date(globalDebugData.timestamp).toLocaleString()}</p>
            <p><strong>Total Links Found:</strong> ${globalDebugData.totalLinksFound}</p>
            <p><strong>Selected URL:</strong> <span class="url">${globalDebugData.finalAnalysis?.selectedUrl || 'None'}</span></p>
          </div>

          <h2>🔗 Found Links & Ranking</h2>
          <div class="section">
            ${globalDebugData.links.length === 0 ? 
              '<p>No TOS/Privacy Policy links found on this page.</p>' :
              globalDebugData.links.map(link => `
                <div class="link-item ${link.href === globalDebugData.bestLink?.href ? 'best-link' : ''}">
                  <p><strong>Rank #${link.ranking}</strong> ${link.href === globalDebugData.bestLink?.href ? '👑 <strong>(SELECTED FOR ANALYSIS)</strong>' : ''}</p>
                  <p><strong>Text:</strong> "${link.text}"</p>
                  <p><strong>URL:</strong> <span class="url">${link.fullUrl}</span></p>
                  <p><strong>Confidence:</strong> <span class="confidence">${link.confidence}%</span> | <strong>Quality:</strong> ${link.quality}</p>
                  <p><strong>Matching Keywords:</strong> ${link.matchingKeywords?.join(', ') || 'None'}</p>
                  <p><strong>Internal Link:</strong> ${link.isInternal ? '✅ Yes' : '❌ No'}</p>
                </div>
              `).join('')
            }
          </div>

          <h2>📄 Content Analysis Results</h2>
          <div class="section">
            ${Object.keys(globalDebugData.contentSamples).map(url => `
              <h3>Content from: <span class="url">${url}</span></h3>
              <div class="content-preview">
                <p><strong>Fetch Status:</strong> ${globalDebugData.contentSamples[url].fetchSuccess ? '✅ Success' : '❌ Failed'}</p>
                <p><strong>Content Length:</strong> ${globalDebugData.contentSamples[url].contentLength} characters</p>
                ${globalDebugData.contentSamples[url].error ? `<p><strong>Error:</strong> ${globalDebugData.contentSamples[url].error}</p>` : ''}
                <p><strong>Content Preview (first 500 chars):</strong></p>
                <div class="content-preview">${globalDebugData.contentSamples[url].preview}</div>
              </div>
            `).join('')}
          </div>

          ${globalDebugData.finalAnalysis ? `
          <h2>🤖 Content Sent to AI Analysis</h2>
          <div class="section ai-prompt">
            <p><strong>Selected URL:</strong> <span class="url">${globalDebugData.finalAnalysis.selectedUrl}</span></p>
            <p><strong>Content Length:</strong> ${globalDebugData.finalAnalysis.contentLength} characters</p>
            <p><strong>Method:</strong> ${globalDebugData.finalAnalysis.method}</p>
            <p><strong>Confidence:</strong> ${globalDebugData.finalAnalysis.confidence}%</p>
            <h3>📝 Full Content Being Analyzed:</h3>
            <div class="full-content">${globalDebugData.finalAnalysis.selectedContent?.substring(0, 25000)}${globalDebugData.finalAnalysis.selectedContent?.length > 25000 ? '\n\n... (content truncated for display, but full content sent to AI)' : ''}</div>
          </div>
          ` : ''}

          <h2>⚡ Processing Steps</h2>
          <div class="section">
            ${globalDebugData.steps.map((step, index) => `
              <div class="step">
                <p><strong>Step ${index + 1}:</strong> ${step.step}</p>
                <p><strong>Time:</strong> ${new Date(step.timestamp).toLocaleTimeString()}</p>
                <p><strong>Description:</strong> ${step.description}</p>
                ${step.url ? `<p><strong>URL:</strong> <span class="url">${step.url}</span></p>` : ''}
                ${step.details ? `<pre>${JSON.stringify(step.details, null, 2)}</pre>` : ''}
              </div>
            `).join('')}
          </div>

          <h2>📊 Raw Debug Data</h2>
          <div class="section">
            <details>
              <summary>Click to view raw JSON data</summary>
              <pre style="background: #f8f9fa; padding: 15px; overflow: auto; max-height: 400px;">${JSON.stringify(globalDebugData, null, 2)}</pre>
            </details>
          </div>
        `;
      }
    }, 500);
  }

  // Configuration
  const CONFIG = {
    // Keywords to identify Terms of Service links (case-insensitive)
    TERMS_KEYWORDS: [
      'terms of use',
      'terms and conditions', 
      'terms of service',
      'conditions of use',
      'user agreement',
      'privacy policy',
      'privacy notice',
      'privacy statement',
      'legal notice',
      'terms & conditions',
      'service agreement',
      'user terms',
      'legal terms',
      'terms',
      'tos',
      'eula',
      'end user license agreement',
      'end user license',
      'acceptable use policy',
      'community guidelines',
      'data policy',
      'cookie policy',
      'data protection',
      'privacy and cookies',
      'legal information',
      'legal disclaimer',
      'privacy center',
      'legal center',
      'gdpr',
      'ccpa'
    ],
    
    // URL keywords that must appear in the URL path for valid terms links
    URL_TERMS_KEYWORDS: [
      'terms',
      'tos',
      'privacy',
      'legal',
      'eula',
      'agreement',
      'policy',
      'policies',
      'conditions',
      'service',
      'user',
      'data',
      'cookie',
      'cookies',
      'gdpr',
      'ccpa',
      'notice',
      'disclaimer',
      'guidelines',
      'acceptable',
      'community',
      'license',
      'licensing',
      'center',
      'centre',
      'information',
      'statement',
      'protection'
    ],
    
    // Maximum content length to extract
    MAX_CONTENT_LENGTH: 100000,
    
    // Minimum content length for valid terms
    MIN_CONTENT_LENGTH: 200,
    
    // Maximum number of links to fetch (user requested max 4)
    MAX_LINKS_TO_FETCH: 4,
    
    // Fetch timeout in milliseconds
    FETCH_TIMEOUT: 10000
  };
  
  // State management
  let isAnalyzing = false;
  let lastAnalysisTime = 0;
  
  /**
   * Initialize content script
   */
  function initialize() {
    debugLogger.info('🚀 Termily content script initializing on:', window.location.href);
    
    // Don't run on chrome:// or extension pages
    if (window.location.protocol === 'chrome:' || 
        window.location.protocol === 'chrome-extension:') {
      debugLogger.warn('⚠️ Skipping analysis on internal page');
      return;
    }
    
    // Debounce analysis to avoid multiple rapid scans
    const now = Date.now();
    if (now - lastAnalysisTime < 2000) {
      debugLogger.warn('⚠️ Debouncing analysis request (too soon since last)');
      return;
    }
    lastAnalysisTime = now;
    
    debugLogger.debug('✅ Passed initialization checks, scheduling analysis...');
    
    // Start analysis after a brief delay to ensure page is fully loaded
    setTimeout(() => {
      debugLogger.debug('🎯 Starting delayed analysis...');
      analyzeCurrentPage();
    }, 1000);
  }
  
  /**
   * Main function to analyze the current page for Terms content
   */
  async function analyzeCurrentPage() {
    if (isAnalyzing) {
      debugLogger.warn('⚠️ Analysis already in progress, skipping...');
      return;
    }
    isAnalyzing = true;
    debugLogger.info('🔍 Starting enhanced Terms of Service analysis...');
    
    // Send process update to popup
    sendProcessUpdate('starting', 'Starting Terms of Service analysis...');
    
    try {
      debugLogger.trackAnalysisStage('main-analysis', 'starting');
      const analysis = await performComprehensiveTermsAnalysis();
      
      if (analysis.found) {
        debugLogger.info('✅ Terms content detected:', {
          strategy: analysis.strategy,
          type: analysis.type,
          confidence: analysis.confidence,
          contentLength: analysis.content?.length
        });
        
        debugLogger.trackAnalysisStage('content-found', 'success', {
          strategy: analysis.strategy,
          confidence: analysis.confidence
        });
        
        // Removed: Download extracted Terms content to a file
        // downloadContentFile(`terms-content-${Date.now()}.txt`, analysis.content);
        
        // Store final results in debug data
        globalDebugData.aiInput = {
          content: analysis.content,
          contentLength: analysis.content?.length,
          strategy: analysis.strategy,
          sourceUrl: analysis.url || analysis.sourceUrl,
          sentToBackground: Date.now()
        };
        
        globalDebugData.steps.push({
          step: 'Send to Background for AI Analysis',
          timestamp: Date.now(),
          description: `Sending content to background script for AI analysis`,
          details: {
            strategy: analysis.strategy,
            sourceUrl: analysis.url || analysis.sourceUrl,
            contentLength: analysis.content?.length
          }
        });
        
        sendProcessUpdate('success', `Found Terms content using ${analysis.strategy} strategy`, analysis);
        
        // Send results to background script
        debugLogger.trackMessage('termsContentFound', 'send', { strategy: analysis.strategy });
        chrome.runtime.sendMessage({
          action: 'termsContentFound',
          data: analysis
        }).catch(error => {
          debugLogger.error('❌ Failed to send message to background:', error);
        });
      } else {
        debugLogger.warn('⚠️ No Terms of Service content found on this page');
        debugLogger.trackAnalysisStage('no-content', 'warning');
        
        sendProcessUpdate('no-results', 'No Terms of Service content found on this page');
        
        // Send "no terms found" message to background script
        debugLogger.trackMessage('noTermsFound', 'send');
        chrome.runtime.sendMessage({
          action: 'noTermsFound',
          data: { url: window.location.href }
        }).catch(error => {
          debugLogger.error('❌ Failed to send no-terms message to background:', error);
        });
      }
      
    } catch (error) {
      debugLogger.error('❌ Error during Terms analysis:', error);
      debugLogger.trackAnalysisStage('analysis-error', 'error', { error: error.message });
      sendProcessUpdate('error', `Analysis failed: ${error.message}`);
    } finally {
      isAnalyzing = false;
      debugLogger.info('🏁 Analysis completed, reset isAnalyzing flag');
    }
  }

  /**
   * Send process updates to the popup for real-time feedback
   */
  function sendProcessUpdate(status, message, data = null) {
    debugLogger.info(`📊 Process Update [${status.toUpperCase()}]: ${message}`);
    
    debugLogger.trackMessage('processUpdate', 'send', { status, message });
    
    chrome.runtime.sendMessage({
      action: 'processUpdate',
      status: status,
      message: message,
      data: data,
      timestamp: Date.now(),
      url: window.location.href
    }).catch(error => {
      debugLogger.warn('⚠️ Failed to send process update:', error);
    });
  }

  /**
   * Comprehensive Terms analysis following the progressive strategy
   */
  async function performComprehensiveTermsAnalysis() {
    const results = {
      found: false,
      content: '',
      url: window.location.href,
      type: 'unknown',
      sourceUrl: window.location.href,
      confidence: 0,
      extractionMethod: 'none',
      foundUrls: [],
      strategy: 'none',
      processLog: []
    };

    debugLogger.info('🔍 Starting comprehensive Terms of Service analysis...');
    debugLogger.trackAnalysisStage('comprehensive-analysis', 'starting');
    
    sendProcessUpdate('strategy-1', 'Strategy 1: Scraping homepage for Terms links...');

    // Strategy 1: Scrape homepage for Terms links
    debugLogger.trackAnalysisStage('strategy-1-homepage', 'starting');
    const homepageAnalysis = await scrapeHomepageForTermsLinks();
    if (homepageAnalysis.found && homepageAnalysis.urls.length > 0) {
      debugLogger.info('✅ Strategy 1 successful:', {
        urlsFound: homepageAnalysis.urls.length,
        bestLink: homepageAnalysis.bestLink?.text
      });
      
      const bestLink = homepageAnalysis.bestLink;
      sendProcessUpdate('strategy-1-success', 
        `Found ${homepageAnalysis.urls.length} Terms links on homepage. Best: "${bestLink.text}" (${bestLink.confidence}%)`, {
        urls: homepageAnalysis.urls,
        links: homepageAnalysis.rankedLinks || homepageAnalysis.links,
        bestLink: bestLink,
        ranking: homepageAnalysis.rankedLinks ? homepageAnalysis.rankedLinks.slice(0, 3).map(l => 
          `#${l.rank}: ${l.text} (${l.confidence}% - ${l.quality})`) : null
      });
      
      // Try to fetch and analyze content from the best homepage link
      debugLogger.debug('Attempting to fetch content from homepage links...');
      const bestContent = await fetchAndAnalyzeBestContent(homepageAnalysis.urls);
      if (bestContent.found) {
        debugLogger.info('✅ Successfully extracted content from homepage strategy');
        sendProcessUpdate('content-found', `Successfully extracted content from: ${bestContent.url}`);
        return {
          ...results,
          found: true,
          content: bestContent.content,
          url: bestContent.url,
          sourceUrl: bestContent.url, // Ensure sourceUrl is the TOS page, not current page
          type: bestContent.type,
          confidence: bestContent.confidence,
          extractionMethod: 'homepage-scraping',
          foundUrls: homepageAnalysis.urls,
          rankedLinks: homepageAnalysis.rankedLinks,
          strategy: 'homepage'
        };
      } else {
        debugLogger.warn('⚠️ Found homepage links but could not extract content');
        sendProcessUpdate('strategy-1-partial', 'Found links but could not extract content', {
          urls: homepageAnalysis.urls,
          links: homepageAnalysis.rankedLinks || homepageAnalysis.links,
          bestLink: homepageAnalysis.bestLink
        });
        // Store links for later display
        results.foundUrls = homepageAnalysis.urls;
        results.rankedLinks = homepageAnalysis.rankedLinks;
        results.strategy = 'homepage-links-only';
      }
    } else {
      debugLogger.info('ℹ️ Strategy 1: No Terms links found on homepage');
      sendProcessUpdate('strategy-1-none', 'No Terms links found on homepage');
    }

    // Strategy 2: Analyze current page for Terms links and content
    debugLogger.trackAnalysisStage('strategy-2-current-page', 'starting');
    sendProcessUpdate('strategy-2', 'Strategy 2: Analyzing current page...');
    const currentPageAnalysis = await analyzeCurrentPageForTerms();
    if (currentPageAnalysis.found) {
      debugLogger.info('✅ Strategy 2 successful:', {
        method: currentPageAnalysis.method,
        confidence: currentPageAnalysis.confidence
      });
      
      sendProcessUpdate('strategy-2-success', `Found Terms content on current page using ${currentPageAnalysis.method}`);
      return {
        ...results,
        found: true,
        content: currentPageAnalysis.content,
        url: currentPageAnalysis.url || window.location.href,
        type: currentPageAnalysis.type,
        confidence: currentPageAnalysis.confidence,
        extractionMethod: currentPageAnalysis.method,
        foundUrls: currentPageAnalysis.foundUrls || [],
        strategy: 'current-page'
      };
    } else {
      debugLogger.info('ℹ️ Strategy 2: No Terms content found on current page');
      sendProcessUpdate('strategy-2-none', 'No Terms content found on current page');
    }

    // Strategy 3: Try common TOS URL patterns
    debugLogger.trackAnalysisStage('strategy-3-common-urls', 'starting');
    sendProcessUpdate('strategy-3', 'Strategy 3: Trying common TOS URL patterns...');
    const commonUrlAnalysis = await tryCommonTosUrls();
    if (commonUrlAnalysis.found) {
      debugLogger.info('✅ Strategy 3 successful:', {
        url: commonUrlAnalysis.url,
        confidence: commonUrlAnalysis.confidence
      });
      
      sendProcessUpdate('strategy-3-success', `Found Terms content at: ${commonUrlAnalysis.url}`);
      return {
        ...results,
        found: true,
        content: commonUrlAnalysis.content,
        url: commonUrlAnalysis.url,
        type: commonUrlAnalysis.type,
        confidence: commonUrlAnalysis.confidence,
        extractionMethod: 'common-url-pattern',
        foundUrls: [commonUrlAnalysis.url],
        strategy: 'common-urls'
      };
    } else {
      debugLogger.info('ℹ️ Strategy 3: No Terms content found at common URL patterns');
      sendProcessUpdate('strategy-3-none', 'No Terms content found at common URL patterns');
    }

    // If we found links but no content, still report them
    if (results.foundUrls.length > 0) {
      debugLogger.info('ℹ️ Found links but no extractable content:', {
        linkCount: results.foundUrls.length
      });
      
      sendProcessUpdate('links-only', `Found ${results.foundUrls.length} Terms links but could not analyze content`, {
        urls: results.foundUrls
      });
      return {
        ...results,
        found: true,
        content: `Found ${results.foundUrls.length} Terms of Service links`,
        confidence: 30,
        extractionMethod: 'links-detected'
      };
    }

    debugLogger.warn('⚠️ No Terms of Service content found using any strategy');
    sendProcessUpdate('no-results', 'No Terms of Service content found using any strategy');
    return results;
  }

  /**
   * Scrape the homepage/root URL for Terms of Service links
   */
  async function scrapeHomepageForTermsLinks() {
    try {
      const origin = new URL(window.location.href).origin;
      console.log('Fetching homepage content from:', origin);
      
      const response = await new Promise(resolve =>
        chrome.runtime.sendMessage({ action: 'fetchPageContent', url: origin }, resolve)
      );

      if (!response.success || !response.content) {
        console.log('Failed to fetch homepage content');
        return { found: false, urls: [] };
      }

      // Parse the homepage HTML
      const parser = new DOMParser();
      const homeDoc = parser.parseFromString(response.content, 'text/html');
      
      // Find all anchor elements
      const anchorElements = [...homeDoc.querySelectorAll('a[href]')];
      const termsUrls = [];

      // Analyze each anchor for Terms-related content
      anchorElements.forEach(el => {
        const text = (el.textContent || '').trim().toLowerCase();
        const href = el.getAttribute('href') || '';
        const hrefLower = href.toLowerCase();
        const title = (el.getAttribute('title') || '').trim().toLowerCase();
        
        // Check if this link matches Terms keywords
        const matchingKeywords = CONFIG.TERMS_KEYWORDS.filter(keyword => 
          text.includes(keyword) || 
          hrefLower.includes(keyword.replace(/\s+/g, '')) ||
          title.includes(keyword)
        );

        if (matchingKeywords.length > 0) {
          try {
            const urlObj = new URL(href, origin);
            // Only include links on the same site
            if (urlObj.origin !== origin) return;
            const absoluteUrl = urlObj.href;
            const confidence = calculateLinkConfidence(el, matchingKeywords);

            termsUrls.push({
              url: absoluteUrl,
              text: text,
              href: href,
              title: title,
              confidence: confidence,
              matchingKeywords: matchingKeywords,
              type: determineTermsType(text + ' ' + hrefLower + ' ' + title)
            });
          } catch (error) {
            console.warn('Invalid URL found on homepage:', href, error);
          }
        }
      });

      // ENHANCED: Sort by confidence and add ranking information
      const uniqueUrls = [...new Map(termsUrls.map(item => [item.url, item])).values()]
        .sort((a, b) => b.confidence - a.confidence)
        .map((item, index) => ({
          ...item,
          rank: index + 1,
          isBest: index === 0,
          quality: item.confidence >= 70 ? 'excellent' : 
                  item.confidence >= 50 ? 'good' : 
                  item.confidence >= 30 ? 'fair' : 'poor'
        }));

      if (uniqueUrls.length > 0) {
        console.log(`Found ${uniqueUrls.length} Terms links on homepage (ranked by quality):`, 
          uniqueUrls.map(u => `${u.rank}. ${u.text} (${u.confidence}%) - ${u.quality}`));
        
        return {
          found: true,
          urls: uniqueUrls.map(u => u.url),
          links: uniqueUrls,
          bestLink: uniqueUrls[0],
          rankedLinks: uniqueUrls
        };
      }

      return { found: false, urls: [] };
      
    } catch (error) {
      console.error('Error scraping homepage for Terms links:', error);
      return { found: false, urls: [] };
    }
  }

  /**
   * Analyze current page for Terms content (Strategy 2)
   */
  async function analyzeCurrentPageForTerms() {
    console.log('Analyzing current page for Terms content...');

    // Method 1: Check if current page IS a terms page
    const currentPageAnalysis = analyzeCurrentPageAsTerms();
    if (currentPageAnalysis.isTermsPage) {
      console.log('Current page identified as Terms page');
      return {
        found: true,
        content: currentPageAnalysis.content,
        url: window.location.href,
        sourceUrl: window.location.href, // 🔧 FIX: When current page IS the terms page
        type: currentPageAnalysis.type,
        confidence: currentPageAnalysis.confidence,
        method: 'current-page-content',
        foundUrls: [window.location.href]
      };
    }

    // Method 2: Look for Terms links on current page (PRIORITIZED)
    console.log('🔍 DEBUG: Searching for Terms links on current page...');
    globalDebugData.steps.push({
      step: 'Link Discovery',
      timestamp: Date.now(),
      description: 'Scanning current page for TOS and Privacy Policy links'
    });
    
    const linksAnalysis = await findTermsLinks();
    
    // Store detailed link information for debug viewer
    globalDebugData.links = linksAnalysis.links?.map((link, index) => ({
      index: index + 1,
      text: link.text,
      href: link.href,
      fullUrl: new URL(link.href, window.location.href).href,
      confidence: link.confidence,
      matchingKeywords: link.matchingKeywords,
      title: link.title,
      isInternal: isInternalLink(link.href),
      ranking: linksAnalysis.rankedLinks?.find(rl => rl.href === link.href)?.rank || 'N/A',
      quality: linksAnalysis.rankedLinks?.find(rl => rl.href === link.href)?.quality || 'N/A'
    })) || [];
    
    globalDebugData.bestLink = linksAnalysis.bestLink;
    globalDebugData.totalLinksFound = linksAnalysis.links?.length || 0;
    
    console.log('🔗 DEBUG: Found links analysis result:', {
      linksFound: linksAnalysis.links?.length || 0,
      links: globalDebugData.links,
      bestLink: linksAnalysis.bestLink
    });
    
    // Check if we actually found suitable links
    if (linksAnalysis.links.length === 0) {
      console.log('❌ DEBUG: No suitable Terms links found on current page');
      globalDebugData.steps.push({
        step: 'Link Analysis Failed',
        timestamp: Date.now(),
        description: 'No suitable Terms of Service or Privacy Policy links found'
      });
      
      // Return unsuccessful result to avoid wasting AI credits
      return {
        found: false,
        reason: 'no-suitable-links',
        message: 'No Terms of Service or Privacy Policy links found on this page',
        method: 'current-page-links-search',
        totalLinksScanned: document.querySelectorAll('a[href]').length,
        termsLinksFound: 0
      };
    }
    
    if (linksAnalysis.links.length > 0) {
      const urls = linksAnalysis.links.map(link => {
        try {
          return new URL(link.href, window.location.href).href;
        } catch (e) {
          return link.href;
        }
      });

      console.log('📋 DEBUG: URLs to analyze:', urls);

      // Try to get content from the best link
      const bestContent = await fetchAndAnalyzeBestContent(urls);
      console.log('📄 DEBUG: Best content result:', {
        found: bestContent.found,
        url: bestContent.url,
        contentLength: bestContent.content?.length,
        confidence: bestContent.confidence
      });
      
      if (bestContent.found) {
        console.log('✅ DEBUG: Returning successful TOS content analysis:', {
          url: bestContent.url,
          sourceUrl: bestContent.url, // This should be the TOS page URL
          method: 'current-page-links',
          contentLength: bestContent.content?.length
        });
        
        // Store the final analysis input for debug viewer
        globalDebugData.finalAnalysis = {
          selectedUrl: bestContent.url,
          selectedContent: bestContent.content,
          contentLength: bestContent.content?.length,
          method: 'current-page-links',
          confidence: bestContent.confidence,
          analysisTime: Date.now()
        };
        
        globalDebugData.steps.push({
          step: 'Final Analysis Preparation',
          timestamp: Date.now(),
          description: `Selected best content from: ${bestContent.url}`,
          details: {
            contentLength: bestContent.content?.length,
            confidence: bestContent.confidence,
            method: 'TOS Link Analysis'
          }
        });
        
        // Open debug viewer in new tab
        setTimeout(() => {
          openDebugViewerWithContent();
        }, 1000);
        
        return {
          found: true,
          content: bestContent.content,
          url: bestContent.url,
          sourceUrl: bestContent.url, // Ensure sourceUrl is the TOS page, not current page
          type: bestContent.type,
          confidence: bestContent.confidence,
          method: 'current-page-links',
          foundUrls: urls,
          rankedLinks: linksAnalysis.rankedLinks,
          bestLink: linksAnalysis.bestLink
        };
      } else {
        // Found links but couldn't get content, still report the finding
        return {
          found: true,
          content: `Terms of Service link found: ${linksAnalysis.bestLink?.text || 'Link detected'}`,
          url: urls[0] || window.location.href,
          sourceUrl: urls[0] || window.location.href, // 🔧 FIX: Set sourceUrl to the actual terms link
          type: linksAnalysis.bestLink?.type || 'terms-general',
          confidence: Math.max(30, linksAnalysis.confidence || 0),
          method: 'current-page-links-found',
          foundUrls: urls,
          rankedLinks: linksAnalysis.rankedLinks,
          bestLink: linksAnalysis.bestLink
        };
      }
    }

    // Method 3: Look for embedded Terms content on the page (as fallback)
    const embeddedAnalysis = findEmbeddedTermsContent();
    if (embeddedAnalysis.found) {
      console.log('🔍 DEBUG: Using embedded content fallback (current page IS the TOS page)');
      console.log('📄 DEBUG: Embedded content details:', {
        url: window.location.href,
        contentLength: embeddedAnalysis.content?.length,
        selector: embeddedAnalysis.selector
      });
      
      return {
        found: true,
        content: embeddedAnalysis.content,
        url: window.location.href,
        sourceUrl: window.location.href, // In this case, current page IS the TOS page
        type: embeddedAnalysis.type,
        confidence: embeddedAnalysis.confidence,
        method: 'embedded-content',
        foundUrls: [window.location.href]
      };
    }

    console.log('No Terms content found on current page');
    return { found: false };
  }

  /**
   * Try common Terms of Service URL patterns (Strategy 3)
   */
  async function tryCommonTosUrls() {
    const origin = new URL(window.location.href).origin;
    
    // Common TOS URL patterns to try
    const commonPatterns = [
      'terms',
      'terms-of-service', 
      'terms-of-use',
      'terms-and-conditions',
      'tos',
      'privacy',
      'privacy-policy',
      'privacy-notice',
      'legal',
      'legal-notice',
      'user-agreement',
      'eula',
      'service-agreement',
      'acceptable-use',
      'community-guidelines',
      'data-policy',
      'cookie-policy',
      'gdpr',
      'ccpa'
    ];

    console.log('Trying common TOS URL patterns...');

    for (const pattern of commonPatterns) {
      const candidateUrl = `${origin}/${pattern}`;
      
      try {
        console.log(`Checking: ${candidateUrl}`);
        const response = await new Promise(resolve => 
          chrome.runtime.sendMessage({ action: 'fetchPageContent', url: candidateUrl }, resolve)
        );

        if (response.success && response.content && response.content.length > CONFIG.MIN_CONTENT_LENGTH) {
          const contentAnalysis = checkContentForTermsLanguage(response.content);
          
          // ENHANCED: For common URL patterns, require strong content indicators
          const hasStrongIndicators = contentAnalysis.hasStrongIndicators;
          const goodScore = contentAnalysis.score > 40;
          
          if (hasStrongIndicators && goodScore) {
            console.log(`Found Terms content at: ${candidateUrl} (score: ${contentAnalysis.score}, strong indicators: ${contentAnalysis.strongPhrasesCount})`);
            
            return {
              found: true,
              content: response.content.replace(/\s+/g, ' ').trim().substring(0, CONFIG.MAX_CONTENT_LENGTH),
              url: candidateUrl,
              sourceUrl: candidateUrl, // 🔧 FIX: Set sourceUrl to the terms URL
              type: determineTermsType(pattern + ' ' + response.content.substring(0, 500)),
              confidence: contentAnalysis.score,
              pattern: pattern
            };
          }
        }
      } catch (error) {
        console.log(`Failed to fetch ${candidateUrl}:`, error.message);
        // Continue to next pattern
      }
    }

    console.log('No Terms content found at common URL patterns');
    return { found: false };
  }

  /**
   * Fetch and analyze content from a list of URLs to find the best Terms content
   */
  async function fetchAndAnalyzeBestContent(urls) {
    // ENHANCED: Limit to maximum 4 URLs as requested
    const maxUrls = Math.min(urls.length, 4);
    const results = [];

    console.log(`Fetching and analyzing content from ${maxUrls} URLs (max 4)...`);
    
    // Send update about link processing
    chrome.runtime.sendMessage({
      action: 'linkProcessingUpdate',
      stage: 'starting',
      message: `Starting to analyze ${maxUrls} detected links...`,
      linksCount: maxUrls,
      timestamp: Date.now()
    }).catch(console.warn);

    for (let i = 0; i < maxUrls; i++) {
      const url = urls[i];
      
      // Send progress update for each link
      chrome.runtime.sendMessage({
        action: 'linkProcessingUpdate',
        stage: 'processing',
        message: `Analyzing link ${i + 1}/${maxUrls}: ${new URL(url).pathname}`,
        currentLink: i + 1,
        totalLinks: maxUrls,
        timestamp: Date.now()
      }).catch(console.warn);
      
      try {
        console.log(`🌐 DEBUG: Fetching content from URL ${i + 1}/${maxUrls}: ${url}`);
        globalDebugData.steps.push({
          step: `Content Fetch ${i + 1}`,
          timestamp: Date.now(),
          description: `Fetching content from: ${url}`,
          url: url
        });
        
        const response = await new Promise(resolve => 
          chrome.runtime.sendMessage({ action: 'fetchPageContent', url: url }, resolve)
        );

        console.log(`📥 DEBUG: Response from ${url}:`, {
          success: response.success,
          contentLength: response.content?.length,
          hasContent: !!response.content
        });

        // Store the full content for debug viewer
        if (response.success && response.content) {
          globalDebugData.contentSamples[url] = {
            fullContent: response.content,
            contentLength: response.content.length,
            preview: response.content.substring(0, 500),
            fetchSuccess: true,
            fetchTime: Date.now()
          };
        } else {
          globalDebugData.contentSamples[url] = {
            fullContent: null,
            contentLength: 0,
            preview: 'Failed to fetch content',
            fetchSuccess: false,
            fetchTime: Date.now(),
            error: response.error || 'Unknown error'
          };
        }

        if (response.success && response.content && response.content.length > CONFIG.MIN_CONTENT_LENGTH) {
          const contentAnalysis = checkContentForTermsLanguage(response.content);
          
          // DEBUG: Log content analysis details
          console.log(`🔍 DEBUG: Content analysis for ${url}:`, {
            contentLength: response.content.length,
            score: contentAnalysis.score,
            hasStrongIndicators: contentAnalysis.hasStrongIndicators,
            strongPhrasesCount: contentAnalysis.strongPhrasesCount,
            foundPhrases: contentAnalysis.foundPhrases,
            contentPreview: response.content.substring(0, 300) + '...'
          });
          
          // ENHANCED: Require stronger indicators for URL-based detection
          const hasStrongIndicators = contentAnalysis.hasStrongIndicators;
          const meetsThreshold = contentAnalysis.score > 25; // Reduced from 35 to 25 to be more inclusive
          
          console.log(`🎯 DEBUG: Validation check for ${url}: hasStrongIndicators=${hasStrongIndicators}, meetsThreshold=${meetsThreshold} (score: ${contentAnalysis.score})`);
          
          // Check if URL pattern strongly indicates terms page
          const isKnownTermsURL = url.toLowerCase().match(/\/(terms|privacy|legal|tos|policy|conditions|agreement)\b/);
          const hasMinimumTermsContent = contentAnalysis.score > 10 && contentAnalysis.foundPhrases.length > 0;
          
          console.log(`🎯 DEBUG: URL-based validation: isKnownTermsURL=${!!isKnownTermsURL}, hasMinimumTermsContent=${hasMinimumTermsContent}`);
          
          if ((hasStrongIndicators && meetsThreshold) || (isKnownTermsURL && hasMinimumTermsContent)) {
            results.push({
              url: url,
              content: response.content.replace(/\s+/g, ' ').trim().substring(0, CONFIG.MAX_CONTENT_LENGTH),
              confidence: contentAnalysis.score,
              type: determineTermsType(url + ' ' + response.content.substring(0, 500)),
              contentLength: response.content.length,
              hasStrongIndicators: hasStrongIndicators,
              linkIndex: i + 1
            });
            
            console.log(`✅ Valid content found at link ${i + 1}: ${url} (confidence: ${contentAnalysis.score})`);
          } else {
            console.log(`❌ Content at link ${i + 1} doesn't meet criteria: ${url}`);
          }
        } else {
          console.log(`❌ Failed to fetch or insufficient content at link ${i + 1}: ${url}`);
        }
      } catch (error) {
        console.warn(`Failed to fetch content from ${url}:`, error);
        
        // Send error update
        chrome.runtime.sendMessage({
          action: 'linkProcessingUpdate',
          stage: 'error',
          message: `Failed to analyze link ${i + 1}: ${error.message}`,
          currentLink: i + 1,
          timestamp: Date.now()
        }).catch(console.warn);
      }
    }

    // Send completion update
    chrome.runtime.sendMessage({
      action: 'linkProcessingUpdate',
      stage: 'completed',
      message: `Completed analysis of ${maxUrls} links. Found ${results.length} with valid content.`,
      linksAnalyzed: maxUrls,
      validLinksFound: results.length,
      timestamp: Date.now()
    }).catch(console.warn);

    // Sort by confidence and content length
    results.sort((a, b) => (b.confidence * 2 + b.contentLength / 1000) - (a.confidence * 2 + a.contentLength / 1000));

    if (results.length > 0) {
      const best = results[0];
      console.log(`Best content found at: ${best.url} (confidence: ${best.confidence})`);
      
      return {
        found: true,
        content: best.content,
        url: best.url,
        sourceUrl: best.url, // 🔧 FIX: Set sourceUrl to the terms URL
        type: best.type,
        confidence: best.confidence,
        analyzedLinks: results,
        totalLinksProcessed: maxUrls
      };
    }

    console.log('No suitable content found from any URL');
    return { 
      found: false, 
      analyzedLinks: [],
      totalLinksProcessed: maxUrls
    };
  }

  /**
   * Analyze URL structure to determine if it looks like a Terms of Service page
   */
  function analyzeUrlForTermsIndicators(url) {
    const urlLower = url.toLowerCase();
    const pathname = new URL(url).pathname.toLowerCase();
    const segments = pathname.split('/').filter(seg => seg.length > 0);
    
    let score = 0;
    const reasoning = [];
    
    // High-confidence URL patterns (strong indicators)
    const strongPatterns = [
      'terms-of-service', 'terms-of-use', 'terms-and-conditions',
      'privacy-policy', 'privacy-notice', 'privacy-statement', 
      'user-agreement', 'service-agreement', 'legal-notice',
      'acceptable-use-policy', 'end-user-license-agreement'
    ];
    
    // Medium-confidence patterns
    const mediumPatterns = [
      'terms', 'privacy', 'legal', 'tos', 'eula', 
      'conditions', 'agreement', 'policy', 'gdpr', 'ccpa'
    ];
    
    // Low-confidence patterns (could be terms-related)
    const lowPatterns = [
      'help', 'support', 'about', 'info', 'guidelines',
      'rules', 'community', 'code-of-conduct'
    ];
    
    // Check for strong indicators in path segments
    for (const segment of segments) {
      for (const pattern of strongPatterns) {
        if (segment === pattern || segment.includes(pattern)) {
          score += 50;
          reasoning.push(`Strong match: ${segment} matches ${pattern}`);
          break;
        }
      }
      
      for (const pattern of mediumPatterns) {
        if (segment === pattern) {
          score += 30;
          reasoning.push(`Medium match: ${segment} exact match for ${pattern}`);
          break;
        } else if (segment.includes(pattern)) {
          score += 15;
          reasoning.push(`Medium partial: ${segment} contains ${pattern}`);
          break;
        }
      }
      
      for (const pattern of lowPatterns) {
        if (segment === pattern) {
          score += 10;
          reasoning.push(`Low match: ${segment} matches ${pattern}`);
          break;
        }
      }
    }
    
    // Check domain patterns (some sites use subdomains)
    const hostname = new URL(url).hostname.toLowerCase();
    if (hostname.includes('legal.') || hostname.includes('terms.') || 
        hostname.includes('privacy.') || hostname.includes('policies.')) {
      score += 25;
      reasoning.push(`Domain indicator: ${hostname} suggests legal content`);
    }
    
    // Check for query parameters that might indicate terms content
    const searchParams = new URL(url).searchParams;
    const queryString = url.split('?')[1] || '';
    if (queryString.toLowerCase().includes('terms') || 
        queryString.toLowerCase().includes('privacy') ||
        queryString.toLowerCase().includes('legal')) {
      score += 15;
      reasoning.push(`Query parameter indicator in: ${queryString}`);
    }
    
    // Negative indicators (reduce score for non-terms pages)
    const negativePatterns = [
      'shop', 'buy', 'purchase', 'cart', 'checkout', 'product',
      'blog', 'news', 'article', 'post', 'category', 'tag',
      'user', 'profile', 'account', 'dashboard', 'settings',
      'search', 'results', 'filter', 'browse', 'gallery',
      'contact', 'about-us', 'team', 'careers', 'jobs'
    ];
    
    for (const segment of segments) {
      for (const pattern of negativePatterns) {
        if (segment === pattern || segment.includes(pattern)) {
          score -= 20;
          reasoning.push(`Negative indicator: ${segment} suggests non-terms content`);
          break;
        }
      }
    }
    
    // If URL is just domain root, it's unlikely to be terms
    if (pathname === '/' || pathname === '') {
      score -= 30;
      reasoning.push('Root domain unlikely to be terms page');
    }
    
    // Boost score if multiple terms-related segments
    const termsSegments = segments.filter(seg => 
      strongPatterns.some(pattern => seg.includes(pattern)) ||
      mediumPatterns.some(pattern => seg === pattern)
    );
    
    if (termsSegments.length > 1) {
      score += 20;
      reasoning.push(`Multiple terms segments: ${termsSegments.join(', ')}`);
    }
    
    return {
      score: Math.max(0, score), // Don't allow negative scores
      reasoning: reasoning,
      pathname: pathname,
      segments: segments,
      isLikelyTermsUrl: score > 30
    };
  }

  /**
   * Check if the current page is itself a Terms of Service page
   */
  function analyzeCurrentPageAsTerms() {
    const title = document.title.toLowerCase();
    const url = window.location.href.toLowerCase();
    const content = getPageText();
    
    let isTermsPage = false;
    let confidence = 0;
    let type = 'unknown';
    
    // ENHANCED: First check if URL actually looks like a terms page
    const urlAnalysis = analyzeUrlForTermsIndicators(url);
    
    // Check title for terms indicators
    const titleIndicators = CONFIG.TERMS_KEYWORDS.filter(keyword => 
      title.includes(keyword)
    );
    
    // Check URL for terms indicators  
    const urlIndicators = CONFIG.TERMS_KEYWORDS.filter(keyword =>
      url.includes(keyword.replace(/\s+/g, ''))
    );
    
    // Check content for terms-specific language
    const contentIndicators = checkContentForTermsLanguage(content);
    
    // ENHANCED: More sophisticated confidence calculation
    // URL structure is now the primary indicator
    confidence = (urlAnalysis.score * 2) +           // URL structure gets highest weight
                (titleIndicators.length * 25) +      // Title indicators
                (urlIndicators.length * 20) +        // URL keyword matches
                (contentIndicators.score * 0.5);     // Content gets lower weight to avoid false positives
    
    // ENHANCED: Much stricter criteria - require either strong URL indicators OR very strong content + URL match
    const hasStrongUrlIndicators = urlAnalysis.score > 40;
    const hasModerateUrlWithStrongContent = urlAnalysis.score > 15 && contentIndicators.score > 40;
    const hasExplicitTermsUrl = urlIndicators.length > 0;
    
    if ((hasStrongUrlIndicators || hasModerateUrlWithStrongContent || hasExplicitTermsUrl) && 
        content.length > CONFIG.MIN_CONTENT_LENGTH && 
        confidence > 50) {
      
      isTermsPage = true;
      type = determineTermsType(title + ' ' + url + ' ' + content);
      
      console.log(`Current page identified as Terms page:`, {
        url: window.location.href,
        urlScore: urlAnalysis.score,
        titleIndicators: titleIndicators.length,
        urlIndicators: urlIndicators.length,
        contentScore: contentIndicators.score,
        finalConfidence: confidence,
        reasoning: urlAnalysis.reasoning
      });
    } else {
      console.log(`Current page NOT a Terms page:`, {
        url: window.location.href,
        urlScore: urlAnalysis.score,
        titleIndicators: titleIndicators.length,
        urlIndicators: urlIndicators.length,
        contentScore: contentIndicators.score,
        finalConfidence: confidence,
        reasoning: 'Failed URL verification or confidence threshold',
        urlAnalysis: urlAnalysis.reasoning
      });
    }
    
    return {
      isTermsPage,
      content: isTermsPage ? content.replace(/\s+/g, ' ').trim().substring(0, CONFIG.MAX_CONTENT_LENGTH) : '',
      type,
      confidence,
      titleIndicators,
      urlIndicators,
      contentIndicators,
      urlAnalysis
    };
  }

  /**
   * Validate if a URL contains terms-related keywords in its path
   * @param {string} href - The URL to validate
   * @returns {Object} - Validation result with score and matched keywords
   */
  function validateTermsUrl(href) {
    try {
      const url = new URL(href, window.location.href);
      const pathname = url.pathname.toLowerCase();
      const search = url.search.toLowerCase();
      const fullPath = pathname + search;
      
      const matchedKeywords = CONFIG.URL_TERMS_KEYWORDS.filter(keyword => 
        fullPath.includes(keyword.toLowerCase())
      );
      
      // Calculate URL validation score
      let score = 0;
      if (matchedKeywords.length > 0) {
        score = Math.min(100, matchedKeywords.length * 30); // 30 points per keyword, max 100
        
        // Bonus for exact matches
        const exactMatches = ['terms', 'privacy', 'legal', 'policy', 'tos', 'eula'].filter(exact => 
          fullPath.includes(`/${exact}`) || fullPath.includes(`${exact}.`) || fullPath.includes(`${exact}-`) || fullPath.includes(`_${exact}`)
        );
        score += exactMatches.length * 20;
      }
      
      return {
        isValid: matchedKeywords.length > 0,
        score: Math.min(100, score),
        matchedKeywords,
        fullPath,
        reasoning: matchedKeywords.length > 0 
          ? `URL contains terms keywords: ${matchedKeywords.join(', ')}`
          : 'URL does not contain any terms-related keywords'
      };
    } catch (error) {
      return {
        isValid: false,
        score: 0,
        matchedKeywords: [],
        fullPath: href,
        reasoning: 'Invalid URL format'
      };
    }
  }

  /**
   * Find Terms links on the current page
   */
  async function findTermsLinks() {
    const links = [];
    
    console.log('Searching for Terms links on current page...');
    
    // Get all anchor elements
    const anchors = document.querySelectorAll('a[href]');
    
    anchors.forEach(link => {
      const linkText = (link.textContent || '').trim().toLowerCase();
      const href = link.getAttribute('href') || '';
      const hrefLower = href.toLowerCase();
      const title = (link.getAttribute('title') || '').trim().toLowerCase();
      
      // Check if this link matches Terms keywords
      const matchingKeywords = CONFIG.TERMS_KEYWORDS.filter(keyword => 
        linkText.includes(keyword) || 
        hrefLower.includes(keyword.replace(/\s+/g, '')) ||
        title.includes(keyword)
      );

      if (matchingKeywords.length > 0) {
        // Only include links on the same domain as current page
        if (!isInternalLink(href)) {
          console.log('Skipping external TOS link:', href);
          return;
        }
        
        // Validate that URL actually contains terms-related keywords
        const urlValidation = validateTermsUrl(href);
        if (!urlValidation.isValid) {
          console.log(`Skipping link with invalid URL (no terms keywords in path):`, {
            text: linkText,
            href: href,
            reason: urlValidation.reasoning
          });
          return;
        }
        
        const confidence = calculateLinkConfidence(link, matchingKeywords);
        // Boost confidence based on URL validation score
        const adjustedConfidence = Math.min(100, confidence + (urlValidation.score * 0.3));
        
        links.push({
          element: link,
          text: linkText,
          href: href,
          title: title,
          matchingKeywords: matchingKeywords,
          confidence: adjustedConfidence,
          type: determineTermsType(linkText + ' ' + hrefLower + ' ' + title),
          isSameDomain: true,
          urlValidation: urlValidation
        });
      }
    });
    
    // ENHANCED: Sort links by confidence and add ranking information
    links.sort((a, b) => b.confidence - a.confidence);
    
    // Add ranking metadata to each link
    const rankedLinks = links.map((link, index) => ({
      ...link,
      rank: index + 1,
      isBest: index === 0,
      quality: link.confidence >= 70 ? 'excellent' : 
              link.confidence >= 50 ? 'good' : 
              link.confidence >= 30 ? 'fair' : 'poor',
      absoluteUrl: isInternalLink(link.href) ? 
        new URL(link.href, window.location.href).href : link.href
    }));
    
    console.log(`Found ${rankedLinks.length} potential Terms links (ranked and URL-validated):`);
    rankedLinks.slice(0, 5).forEach(l => {
      console.log(`${l.rank}. "${l.text}" (${l.confidence}%) - ${l.quality}`);
      console.log(`   URL: ${l.absoluteUrl || l.href}`);
      console.log(`   URL Keywords: ${l.urlValidation?.matchedKeywords?.join(', ') || 'none'}`);
      console.log(`   URL Score: ${l.urlValidation?.score || 0}`);
    });
    
    return {
      links: rankedLinks,
      bestLink: rankedLinks[0] || null,
      confidence: rankedLinks[0]?.confidence || 0,
      rankedLinks: rankedLinks,
      content: '',
      fetchedCount: 0
    };
  }

  /**
   * Look for embedded Terms content on the page
   */
  function findEmbeddedTermsContent() {
    // Look for sections that might contain terms content
    const candidates = [
      'section[class*="terms"]',
      'div[class*="terms"]',
      'div[class*="legal"]',
      'section[id*="terms"]',
      'div[id*="terms"]',
      '[data-section="terms"]',
      '.legal-notice',
      '.privacy-policy',
      '.terms-conditions'
    ];
    
    for (const selector of candidates) {
      const elements = document.querySelectorAll(selector);
      
      for (const element of elements) {
        const rawText = element.textContent.trim();
        // Strip excessive whitespace
        const text = rawText.replace(/\s+/g, ' ');
        
        if (text.length > CONFIG.MIN_CONTENT_LENGTH) {
          const contentAnalysis = checkContentForTermsLanguage(text);
          
          // ENHANCED: Require strong indicators for embedded content too
          if (contentAnalysis.hasStrongIndicators && contentAnalysis.score > 45) {
            return {
              found: true,
              content: text.substring(0, CONFIG.MAX_CONTENT_LENGTH),
              sourceUrl: window.location.href, // 🔧 FIX: Embedded content is on current page
              type: determineTermsType(text),
              confidence: contentAnalysis.score,
              selector: selector,
              element: element
            };
          }
        }
      }
    }
    
    return { found: false };
  }

  /**
   * Get clean text content from the page
   */
  function getPageText() {
    // Remove script and style elements
    const clonedDoc = document.cloneNode(true);
    const scripts = clonedDoc.querySelectorAll('script, style, nav, header, footer');
    scripts.forEach(el => el.remove());
    
    const rawText = clonedDoc.body ? clonedDoc.body.textContent : '';
    // Strip excessive whitespace and return clean text
    return rawText.replace(/\s+/g, ' ').trim();
  }

  /**
   * Check content for Terms of Service specific language patterns
   */
  function checkContentForTermsLanguage(content) {
    const lowerContent = content.toLowerCase();
    
    // Clean content - remove excessive whitespace and normalize
    const cleanContent = content.replace(/\s+/g, ' ').trim().toLowerCase();
    
    // ENHANCED: Strong legal phrases that are very specific to terms/privacy documents
    const strongLegalPhrases = [
      // English phrases
      'you agree to these terms',
      'by using this service',
      'terms of service',
      'terms of use',
      'privacy policy',
      'user agreement',
      'limitation of liability',
      'governing law',
      'dispute resolution',
      'arbitration clause',
      'intellectual property rights',
      'account termination',
      'prohibited uses',
      'acceptable use policy',
      // Slovak/Czech phrases
      'zmluvné podmienky',
      'podmienky používania',
      'podmínky použití',
      'ochrana súkromia',
      'ochrana soukromí',
      'pravidlá používania',
      'pravidla používání',
      'podmienky služby',
      'podmínky služby',
      'používateľská zmluva',
      'uživatelská smlouva',
      // German phrases
      'nutzungsbedingungen',
      'allgemeine geschäftsbedingungen',
      'datenschutzerklärung',
      'datenschutzrichtlinie',
      // French phrases
      'conditions d\'utilisation',
      'politique de confidentialité',
      'conditions générales'
    ];
    
    // Medium strength legal phrases
    const mediumLegalPhrases = [
      // English phrases
      'you agree to',
      'by using',
      'liability',
      'termination',
      'arbitration',
      'disclaimer',
      'user content',
      'data collection',
      'third party',
      'modification of terms',
      'breach of terms',
      'violation of these terms',
      // Slovak/Czech phrases
      'súhlasíte s',
      'souhlasíte s',
      'používaním služby',
      'používáním služby',
      'zodpovednosť',
      'odpovědnost',
      'ukončenie',
      'ukončení',
      'zbieranie údajov',
      'shromažďování dat',
      'tretie strany',
      'třetí strany',
      // German phrases
      'sie stimmen zu',
      'durch die nutzung',
      'haftung',
      'beendigung',
      'datenerhebung',
      'dritte parteien',
      // French phrases
      'vous acceptez',
      'en utilisant',
      'responsabilité',
      'résiliation',
      'collecte de données',
      'tiers'
    ];
    
    // Weak indicators that could appear in many contexts
    const weakLegalPhrases = [
      // English
      'cookies',
      'privacy',
      'legal',
      'terms',
      'policy',
      'agreement',
      // Slovak/Czech
      'súkromie',
      'soukromí',
      'právne',
      'právní',
      'podmienky',
      'podmínky',
      'politika',
      'zmluva',
      'smlouva',
      'pravidlá',
      'pravidla',
      // German
      'datenschutz',
      'rechtlich',
      'bedingungen',
      'richtlinie',
      'vereinbarung',
      // French
      'confidentialité',
      'juridique',
      'conditions',
      'politique',
      'accord'
    ];
    
    let score = 0;
    const foundPhrases = [];
    
    // ENHANCED: Weight phrases by specificity - use cleaned content for better matching
    strongLegalPhrases.forEach(phrase => {
      const matches = (cleanContent.match(new RegExp(phrase, 'g')) || []).length;
      if (matches > 0) {
        score += matches * 15; // Higher weight for strong phrases
        foundPhrases.push({ phrase, count: matches, strength: 'strong' });
      }
    });
    
    mediumLegalPhrases.forEach(phrase => {
      const matches = (cleanContent.match(new RegExp(phrase, 'g')) || []).length;
      if (matches > 0) {
        score += matches * 8; // Medium weight
        foundPhrases.push({ phrase, count: matches, strength: 'medium' });
      }
    });
    
    weakLegalPhrases.forEach(phrase => {
      const matches = (cleanContent.match(new RegExp(phrase, 'g')) || []).length;
      if (matches > 0) {
        score += matches * 3; // Low weight to avoid false positives
        foundPhrases.push({ phrase, count: matches, strength: 'weak' });
      }
    });
    
    // ENHANCED: More nuanced length scoring
    let lengthBonus = 0;
    if (content.length > 2000) lengthBonus += 5;
    if (content.length > 5000) lengthBonus += 10;
    if (content.length > 10000) lengthBonus += 15;
    
    // ENHANCED: Check for legal document structure indicators
    let structureBonus = 0;
    if (cleanContent.includes('section') && cleanContent.includes('clause')) {
      structureBonus += 10;
    }
    if (cleanContent.match(/\d+\.\d+|\d+\)/g)) { // Numbered sections
      structureBonus += 5;
    }
    if (cleanContent.includes('effective date') || cleanContent.includes('last updated')) {
      structureBonus += 8;
    }
    
    // ENHANCED: Negative indicators (reduce score for non-legal content)
    const negativeIndicators = [
      'buy now', 'add to cart', 'shop', 'price', 'sale',
      'blog post', 'article', 'news', 'comment',
      'product description', 'review', 'rating'
    ];
    
    let negativeScore = 0;
    negativeIndicators.forEach(indicator => {
      const matches = (cleanContent.match(new RegExp(indicator, 'g')) || []).length;
      if (matches > 0) {
        negativeScore += matches * 5;
      }
    });
    
    const finalScore = Math.max(0, score + lengthBonus + structureBonus - negativeScore);
    
    return {
      score: Math.min(100, finalScore),
      foundPhrases,
      contentLength: content.length,
      lengthBonus,
      structureBonus,
      negativeScore,
      hasStrongIndicators: foundPhrases.some(p => p.strength === 'strong'),
      strongPhrasesCount: foundPhrases.filter(p => p.strength === 'strong').length
    };
  }

  /**
   * Determine the type of terms document based on content
   */
  function determineTermsType(text) {
    const lowerText = text.toLowerCase();
    
    // Privacy Policy patterns (multilingual)
    if (lowerText.match(/(privacy|súkromie|soukromí|datenschutz|confidentialité).*?(policy|politika|richtlinie|politique|notice)/)) {
      return 'privacy-policy';
    }
    
    // Terms of Service patterns (multilingual)
    if (lowerText.match(/(terms of service|zmluvné podmienky|podmienky služby|podmínky služby|nutzungsbedingungen)/)) {
      return 'terms-of-service';
    }
    
    // Terms of Use patterns
    if (lowerText.match(/(terms of use|podmienky používania|podmínky použití)/)) {
      return 'terms-of-use';
    }
    
    // User Agreement patterns
    if (lowerText.match(/(user agreement|používateľská zmluva|uživatelská smlouva)/)) {
      return 'user-agreement';
    }
    
    // Legal Notice patterns
    if (lowerText.match(/(legal notice|právne upozornenie|právní upozornění)/)) {
      return 'legal-notice';
    }
    
    // Cookie Policy patterns
    if (lowerText.match(/(cookie|cookies).*?(policy|politika|politique)/)) {
      return 'cookie-policy';
    }
    
    return 'terms-general';
  }

  /**
   * Calculate confidence score for a terms link with enhanced ranking
   */
  function calculateLinkConfidence(link, keywords) {
    let confidence = 0;
    const linkText = (link.textContent || '').trim().toLowerCase();
    const href = (link.getAttribute('href') || '').toLowerCase();
    const title = (link.getAttribute('title') || '').toLowerCase();
    
    // ENHANCED: URL-based scoring (highest priority)
    const urlAnalysis = analyzeUrlForTermsIndicators(link.href);
    confidence += urlAnalysis.score;
    
    // ENHANCED: Text content scoring with priority ranking
    const exactMatches = {
      'terms of service': 50,
      'terms of use': 45,
      'privacy policy': 45,
      'privacy notice': 40,
      'user agreement': 40,
      'terms and conditions': 40,
      'legal notice': 35,
      'terms & conditions': 35,
      'acceptable use policy': 35,
      'cookie policy': 30,
      'data policy': 30
    };
    
    // Check for exact text matches
    for (const [text, score] of Object.entries(exactMatches)) {
      if (linkText === text) {
        confidence += score;
        break;
      }
    }
    
    // ENHANCED: Partial keyword matching with weights
    const keywordWeights = {
      'terms of service': 40,
      'privacy policy': 40,
      'terms of use': 35,
      'user agreement': 30,
      'terms': 20,
      'privacy': 20,
      'legal': 15,
      'policy': 10
    };
    
    keywords.forEach(keyword => {
      const weight = keywordWeights[keyword] || 10;
      if (linkText.includes(keyword) || href.includes(keyword.replace(/\s+/g, ''))) {
        confidence += weight;
      }
    });
    
    // ENHANCED: Context and placement bonuses
    if (isInFooter(link)) {
      confidence += 20; // Footer links more likely to be official
    }
    
    if (isInNavigation(link)) {
      confidence += 15; // Navigation links also good
    }
    
    if (isInternalLink(link.href)) {
      confidence += 15; // Internal links preferred
    }
    
    // ENHANCED: Link attributes and structure
    if (title && title.includes('terms') || title.includes('privacy')) {
      confidence += 10;
    }
    
    // Check for common CSS classes that indicate legal links
    const classList = link.classList ? Array.from(link.classList).join(' ').toLowerCase() : '';
    if (classList.includes('legal') || classList.includes('terms') || classList.includes('privacy')) {
      confidence += 10;
    }
    
    // ENHANCED: URL path analysis for ranking
    if (href.includes('/terms') || href.includes('/privacy') || href.includes('/legal')) {
      confidence += 15;
    }
    
    return Math.min(100, confidence);
  }
  
  /**
   * Check if link is in navigation area
   */
  function isInNavigation(link) {
    let parent = link.parentElement;
    let depth = 0;
    
    while (parent && depth < 10) {
      const tagName = parent.tagName.toLowerCase();
      const className = (parent.className || '').toLowerCase();
      const id = (parent.id || '').toLowerCase();
      
      if (tagName === 'nav' || 
          className.includes('nav') || 
          className.includes('menu') ||
          id.includes('nav') ||
          id.includes('menu')) {
        return true;
      }
      
      parent = parent.parentElement;
      depth++;
    }
    
    return false;
  }

  /**
   * Check if link is in the footer section
   */
  function isInFooter(link) {
    let parent = link.parentElement;
    let depth = 0;
    
    while (parent && depth < 10) {
      const tagName = parent.tagName.toLowerCase();
      const className = (parent.className || '').toLowerCase();
      const id = (parent.id || '').toLowerCase();
      
      if (tagName === 'footer' || 
          className.includes('footer') || 
          id.includes('footer')) {
        return true;
      }
      
      parent = parent.parentElement;
      depth++;
    }
    
    return false;
  }

  /**
   * Check if a URL is internal to the current site
   */
  function isInternalLink(url) {
    try {
      const linkUrl = new URL(url, window.location.href);
      return linkUrl.origin === window.location.origin;
    } catch (e) {
      return false;
    }
  }

  /**
   * Handle messages from background script
   */
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    console.log('Content script received message:', request);
    
    switch (request.action) {
      case 'scanForTerms':
        analyzeCurrentPage();
        sendResponse({ success: true });
        break;
        
      case 'getPageContent':
        const content = getPageText();
        sendResponse({ 
          success: true, 
          content: content.substring(0, CONFIG.MAX_CONTENT_LENGTH),
          url: window.location.href
        });
        break;

      case 'testStrategy':
        handleTestStrategy(request.strategy)
          .then(result => sendResponse(result))
          .catch(error => sendResponse({ success: false, error: error.message }));
        return true; // Keep message channel open for async response
        
      default:
        sendResponse({ success: false, error: 'Unknown action' });
    }
  });

  /**
   * Handle test strategy requests from debug mode
   */
  async function handleTestStrategy(strategy) {
    console.log(`Testing strategy: ${strategy}`);
    
    try {
      switch (strategy) {
        case 1:
          const homepageResult = await scrapeHomepageForTermsLinks();
          return { success: true, strategy: 'homepage', result: homepageResult };
          
        case 2:
          const currentPageResult = await analyzeCurrentPageForTerms();
          return { success: true, strategy: 'current-page', result: currentPageResult };
          
        case 3:
          const commonUrlResult = await tryCommonTosUrls();
          return { success: true, strategy: 'common-urls', result: commonUrlResult };
          
        case 'all':
          const allResults = await performComprehensiveTermsAnalysis();
          return { success: true, strategy: 'all-strategies', result: allResults };
          
        default:
          return { success: false, error: 'Invalid strategy' };
      }
    } catch (error) {
      console.error('Test strategy error:', error);
      return { success: false, error: error.message };
    }
  }
  
  // Initialize when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize);
  } else {
    initialize();
  }
  
  console.log('Termily content script loaded successfully');
  
})();