// Node.js script to test Google Gemini endpoint

// Load config
const { GEMINI_API_KEY, GEMINI_API_URL } = require('./config');

// Polyfill fetch for Node.js if needed (Node 18+ has fetch built-in)
let fetchFn = global.fetch;
if (!fetchFn) {
  fetchFn = (...args) => import('node-fetch').then(({ default: fetch }) => fetch(...args));
}

async function testGemini() {
  try {
    // Use contents/parts payload structure for generateContent API
    const payload = {
      contents: [
        { parts: [{ text: 'Hello from Gemini test!' }] }
      ]
    };

    // Build URL with API key query parameter
    const url = `${GEMINI_API_URL}?key=${GEMINI_API_KEY}`;

    const response = await fetchFn(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      console.error('API error', response.status, await response.text());
      return;
    }

    const data = await response.json();
    console.log('Raw response:', JSON.stringify(data, null, 2));
    // Extract generated text from nested content.parts
    const answer = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (answer) {
      console.log('Generated text:', answer.trim());
    } else {
      console.log('No candidates returned');
    }
  } catch (err) {
    console.error('Request failed:', err);
  }
}

testGemini();
