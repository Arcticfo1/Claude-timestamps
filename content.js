// Claude Timestamp Extension - v3.0
// Intercepts network responses to extract timestamps from API data

// Store timestamps from API responses
const messageTimestamps = new Map();

// Intercept fetch requests to capture message data
(function() {
  const originalFetch = window.fetch;
  window.fetch = async function(...args) {
    const response = await originalFetch.apply(this, args);
    
    // Clone response so we don't break the original
    const clonedResponse = response.clone();
    
    try {
      const data = await clonedResponse.json();
      
      // Check if this is a chat messages response
      if (data && Array.isArray(data.chat_messages)) {
        // Store timestamps by message UUID
        for (const msg of data.chat_messages) {
          if (msg.uuid && msg.created_at) {
            messageTimestamps.set(msg.uuid, msg.created_at);
          }
        }
        console.log('Captured timestamps for', data.chat_messages.length, 'messages');
        
        // Trigger timestamp injection
        setTimeout(addTimestamps, 500);
      }
    } catch (e) {
      // Not JSON or failed to parse, ignore
    }
    
    return response;
  };
})();

function addTimestamps() {
  // Find all message elements
  const userMessages = document.querySelectorAll('[data-testid="user-message"]');
  const assistantMessages = document.querySelectorAll('.font-claude-response');
  const allMessages = [...userMessages, ...assistantMessages];
  
  allMessages.forEach((messageDiv) => {
    // Skip if already processed
    if (messageDiv.dataset.timestampAdded) return;
    
    // Try to find message UUID in the DOM
    let messageUuid = null;
    
    // Check data attributes
    messageUuid = messageDiv.dataset.messageId || 
                  messageDiv.dataset.uuid ||
                  messageDiv.getAttribute('data-message-uuid');
    
    // If not found, search in parent elements
    if (!messageUuid) {
      let parent = messageDiv.parentElement;
      for (let i = 0; i < 5 && parent; i++) {
        messageUuid = parent.dataset.messageId || 
                     parent.dataset.uuid ||
                     parent.getAttribute('data-message-uuid');
        if (messageUuid) break;
        parent = parent.parentElement;
      }
    }
    
    // Try React Fiber as fallback
    if (!messageUuid) {
      const reactKey = Object.keys(messageDiv).find(k => k.startsWith('__reactFiber'));
      if (reactKey) {
        let fiber = messageDiv[reactKey];
        for (let i = 0; i < 10; i++) {
          if (!fiber || !fiber.return) break;
          fiber = fiber.return;
          const props = fiber.memoizedProps;
          if (props && props.message && props.message.uuid) {
            messageUuid = props.message.uuid;
            break;
          }
        }
      }
    }
    
    if (!messageUuid) return;
    
    // Get timestamp from our stored map
    const timestamp = messageTimestamps.get(messageUuid);
    if (!timestamp) return;
    
    // Parse ISO 8601 timestamp
    const date = new Date(timestamp);
    if (isNaN(date.getTime())) return;
    
    // Format: Nov 8 2025 - 03:30:00
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const pad = n => n.toString().padStart(2, '0');
    const formatted = `${months[date.getMonth()]} ${date.getDate()} ${date.getFullYear()} - ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
    
    // Create timestamp span
    const timestampSpan = document.createElement('span');
    timestampSpan.textContent = formatted;
    timestampSpan.style.cssText = `
      font-size: 11px;
      color: rgb(136, 136, 136);
      font-weight: 600;
      margin-bottom: 6px;
      display: block;
      font-family: ui-monospace, 'SF Mono', Monaco, 'Cascadia Mono', 'Segoe UI Mono', monospace;
      opacity: 0.7;
      user-select: none;
    `;
    
    // Add data attribute with ISO timestamp
    timestampSpan.setAttribute('data-timestamp', timestamp);
    
    // Insert at the beginning of the message container
    messageDiv.insertBefore(timestampSpan, messageDiv.firstChild);
    
    // Mark as processed
    messageDiv.dataset.timestampAdded = 'true';
  });
}

// Initial run after page load
setTimeout(addTimestamps, 3000);

// Watch for new messages
const observer = new MutationObserver(() => {
  setTimeout(addTimestamps, 300);
});

observer.observe(document.body, {
  childList: true,
  subtree: true
});

// Periodic check
setInterval(addTimestamps, 5000);