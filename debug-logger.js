/**
 * Comprehensive Debug Logger for Termily Extension
 * 
 * Provides detailed logging throughout the analysis process to track
 * where the extension gets stuck and identify performance bottlenecks.
 */

class TermilyDebugLogger {
  constructor(context = 'unknown') {
    this.context = context;
    this.startTime = Date.now();
    this.logs = [];
    this.enabled = true; // Always enabled for debugging
    this.maxLogs = 1000; // Prevent memory issues
  }

  log(level, message, data = null) {
    if (!this.enabled) return;
    
    const timestamp = Date.now();
    const elapsed = timestamp - this.startTime;
    
    const logEntry = {
      timestamp,
      elapsed,
      level: level.toUpperCase(),
      context: this.context,
      message,
      data: data ? this.sanitizeData(data) : null
    };
    
    // Add to internal log
    this.logs.push(logEntry);
    
    // Keep only recent logs to prevent memory issues
    if (this.logs.length > this.maxLogs) {
      this.logs = this.logs.slice(-this.maxLogs);
    }
    
    // Console output with context and timing
    const contextPrefix = `[${this.context.toUpperCase()}]`;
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
  }

  debug(message, data) { this.log('debug', message, data); }
  info(message, data) { this.log('info', message, data); }
  warn(message, data) { this.log('warn', message, data); }
  error(message, data) { this.log('error', message, data); }

  // Track function execution time
  timeFunction(name, fn) {
    const startTime = Date.now();
    this.debug(`Starting function: ${name}`);
    
    try {
      const result = fn();
      
      // Handle promises
      if (result && typeof result.then === 'function') {
        return result
          .then(res => {
            const duration = Date.now() - startTime;
            this.debug(`✅ Function completed: ${name} (${duration}ms)`, { duration });
            return res;
          })
          .catch(err => {
            const duration = Date.now() - startTime;
            this.error(`❌ Function failed: ${name} (${duration}ms)`, { duration, error: err.message });
            throw err;
          });
      } else {
        const duration = Date.now() - startTime;
        this.debug(`✅ Function completed: ${name} (${duration}ms)`, { duration });
        return result;
      }
    } catch (err) {
      const duration = Date.now() - startTime;
      this.error(`❌ Function failed: ${name} (${duration}ms)`, { duration, error: err.message });
      throw err;
    }
  }

  // Track API calls
  trackAPICall(method, url, options = {}) {
    const callId = this.generateId();
    const startTime = Date.now();
    
    this.info(`🌐 API Call Start [${callId}]: ${method} ${url}`, { options: this.sanitizeData(options) });
    
    return {
      success: (response) => {
        const duration = Date.now() - startTime;
        this.info(`✅ API Call Success [${callId}]: ${method} ${url} (${duration}ms)`, { 
          duration, 
          status: response?.status || 'unknown'
        });
      },
      error: (error) => {
        const duration = Date.now() - startTime;
        this.error(`❌ API Call Failed [${callId}]: ${method} ${url} (${duration}ms)`, { 
          duration, 
          error: error.message || error 
        });
      }
    };
  }

  // Track message passing between scripts
  trackMessage(action, direction = 'send', data = null) {
    const icon = direction === 'send' ? '📤' : '📥';
    const msgData = data ? this.sanitizeData(data) : null;
    this.debug(`${icon} Message ${direction}: ${action}`, msgData);
  }

  // Track content analysis stages
  trackAnalysisStage(stage, status, details = null) {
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

  // Get summary of all logs
  getSummary() {
    const totalTime = Date.now() - this.startTime;
    const errorCount = this.logs.filter(l => l.level === 'ERROR').length;
    const warnCount = this.logs.filter(l => l.level === 'WARN').length;
    
    return {
      context: this.context,
      totalTime,
      totalLogs: this.logs.length,
      errors: errorCount,
      warnings: warnCount,
      recentLogs: this.logs.slice(-10)
    };
  }

  // Export logs for debugging
  exportLogs() {
    return {
      context: this.context,
      startTime: this.startTime,
      duration: Date.now() - this.startTime,
      logs: this.logs.slice(), // Copy array
      summary: this.getSummary()
    };
  }

  // Clear logs
  clear() {
    this.logs = [];
    this.startTime = Date.now();
  }

  // Helper methods
  sanitizeData(data) {
    if (!data) return null;
    
    try {
      // Remove sensitive information and limit size
      const sanitized = JSON.parse(JSON.stringify(data, (key, value) => {
        if (typeof key === 'string' && key.toLowerCase().includes('key')) {
          return '[HIDDEN]';
        }
        if (typeof value === 'string' && value.length > 1000) {
          return value.substring(0, 1000) + '... [TRUNCATED]';
        }
        return value;
      }));
      
      return sanitized;
    } catch (e) {
      return '[UNABLE_TO_SERIALIZE]';
    }
  }

  generateId() {
    return Math.random().toString(36).substr(2, 9);
  }
}

// Create global loggers for different contexts
const createLogger = (context) => new TermilyDebugLogger(context);

// Export for different module systems
if (typeof globalThis !== 'undefined') {
  globalThis.TermilyDebugLogger = TermilyDebugLogger;
  globalThis.createDebugLogger = createLogger;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { TermilyDebugLogger, createLogger };
}