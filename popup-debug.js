// Debug popup script
console.log('🎯 DEBUG: Popup script starting...');

document.addEventListener('DOMContentLoaded', async () => {
  console.log('📄 DEBUG: DOM loaded');
  
  // Test ping first
  try {
    console.log('🏓 DEBUG: Testing ping...');
    const pingResult = await sendMessage({ action: 'ping' });
    console.log('✅ DEBUG: Ping result:', pingResult);
    
    if (pingResult.success) {
      showStatus('Background script responsive ✅', 'success');
    } else {
      showStatus('Background script ping failed ❌', 'error');
    }
  } catch (error) {
    console.error('💥 DEBUG: Ping failed:', error);
    showStatus('Background script not responding ❌', 'error');
  }
  
  setupEventListeners();
});

function setupEventListeners() {
  console.log('🎛️ DEBUG: Setting up event listeners...');
  
  const testButton = document.getElementById('testButton');
  const quickTestButton = document.getElementById('quickTest');
  
  if (testButton) {
    testButton.addEventListener('click', async () => {
      console.log('🔘 DEBUG: Test button clicked');
      const question = document.getElementById('questionInput').value.trim();
      await testAPI(question || "What is 2+2?");
    });
  }
  
  if (quickTestButton) {
    quickTestButton.addEventListener('click', async () => {
      console.log('⚡ DEBUG: Quick test button clicked');
      await testAPI("What is 2+2? Please give a short answer.");
    });
  }
}

async function testAPI(question) {
  console.log('🧪 DEBUG: Testing API with question:', question);
  
  showStatus('Testing API connection...', 'loading');
  
  try {
    const result = await sendMessage({
      action: 'testAPI',
      question: question
    });
    
    console.log('📨 DEBUG: API test result:', result);
    
    if (result.success) {
      showStatus('API test successful! ✅', 'success');
      showResponse(result.answer);
    } else {
      showStatus(`API test failed: ${result.error} ❌`, 'error');
      showResponse(`Error: ${result.error}`);
    }
    
  } catch (error) {
    console.error('💥 DEBUG: API test exception:', error);
    showStatus('Communication error ❌', 'error');
    showResponse(`Communication error: ${error.message}`);
  }
}

async function sendMessage(message) {
  console.log('📤 DEBUG: Sending message:', message);
  
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error('Message timeout (15 seconds)'));
    }, 15000);
    
    chrome.runtime.sendMessage(message, (response) => {
      clearTimeout(timeout);
      
      if (chrome.runtime.lastError) {
        console.error('🚨 DEBUG: Runtime error:', chrome.runtime.lastError);
        reject(new Error(chrome.runtime.lastError.message));
      } else {
        console.log('📥 DEBUG: Message response:', response);
        resolve(response || { success: false, error: 'No response' });
      }
    });
  });
}

function showStatus(message, type = 'info') {
  console.log('📋 DEBUG: Status:', message, type);
  const statusDiv = document.getElementById('status');
  if (statusDiv) {
    statusDiv.textContent = message;
    statusDiv.style.display = 'block';
    statusDiv.className = `status ${type}`;
  }
}

function showResponse(text) {
  console.log('📝 DEBUG: Response:', text);
  const responseDiv = document.getElementById('response');
  const responseText = document.getElementById('responseText');
  
  if (responseDiv && responseText) {
    responseText.textContent = text;
    responseDiv.style.display = 'block';
  }
}

console.log('✨ DEBUG: Popup script loaded');