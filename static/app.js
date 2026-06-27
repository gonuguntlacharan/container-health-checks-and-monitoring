// Health Check Polling and Simulation Manager

const LOG_LIMIT = 50;

// Log writer helper
function writeLog(message, type = 'info') {
    const logConsole = document.getElementById('log-console');
    const timestamp = new Date().toISOString().split('T')[1].slice(0, -1); // HH:MM:SS.mmm
    
    const logLine = document.createElement('div');
    logLine.className = `log-line ${type}`;
    logLine.textContent = `[${timestamp}] ${message}`;
    
    logConsole.appendChild(logLine);
    
    // Auto scroll to bottom
    logConsole.scrollTop = logConsole.scrollHeight;
    
    // Maintain max logs limit
    while (logConsole.children.length > LOG_LIMIT) {
        logConsole.removeChild(logConsole.firstChild);
    }
}

// Update status cards based on probe response
function updateProbeCard(probeName, status, httpCode, details) {
    const card = document.getElementById(`card-${probeName}`);
    const badge = document.getElementById(`badge-${probeName}`);
    
    // Clear previous state classes
    card.classList.remove('state-success', 'state-danger', 'state-warning');
    
    // Apply new classes
    if (httpCode === 200) {
        card.classList.add('state-success');
        badge.textContent = `${status} (${httpCode})`;
    } else if (httpCode === 503) {
        card.classList.add('state-warning');
        badge.textContent = `${status} (${httpCode})`;
    } else {
        card.classList.add('state-danger');
        badge.textContent = `${status} (${httpCode})`;
    }
}

// Fetch single probe and log details
async function checkProbe(name, endpoint) {
    try {
        const response = await fetch(endpoint);
        const data = await response.json();
        const statusText = data.status || (response.ok ? 'healthy' : 'failed');
        
        updateProbeCard(name, statusText, response.status, data.message);
        
        // Log info/warnings
        const logType = response.ok ? 'info' : (response.status === 503 ? 'warn' : 'error');
        writeLog(`Container Health Probe: GET ${endpoint} -> HTTP ${response.status} (${statusText})`, logType);
    } catch (error) {
        updateProbeCard(name, 'error', 0, error.message);
        writeLog(`Container Health Probe: GET ${endpoint} -> Network Error: ${error.message}`, 'error');
    }
}

// Poll state and update uptime
async function updateSystemState() {
    try {
        const response = await fetch('/api/status');
        const state = await response.json();
        
        document.getElementById('uptime-display').textContent = `${state.uptime_seconds}s`;
        
        // Update simulation button styles
        const dbDownBtn = document.getElementById('btn-db-down');
        const dbUpBtn = document.getElementById('btn-db-up');
        const deadlockBtn = document.getElementById('btn-deadlock');
        
        if (state.database_connected) {
            dbUpBtn.style.opacity = '1';
            dbDownBtn.style.opacity = '0.6';
        } else {
            dbUpBtn.style.opacity = '0.6';
            dbDownBtn.style.opacity = '1';
        }
        
        if (!state.application_responsive) {
            deadlockBtn.style.opacity = '1';
            deadlockBtn.textContent = 'Application Is Deadlocked!';
        } else {
            deadlockBtn.style.opacity = '0.7';
            deadlockBtn.textContent = 'Simulate Application Deadlock';
        }
    } catch (e) {
        console.error("Failed to fetch system state", e);
    }
}

// Trigger simulation endpoints via POST
async function triggerSimulation(endpoint) {
    writeLog(`[CONTROL] Triggering simulation: ${endpoint}`, 'system');
    try {
        const response = await fetch(endpoint, { method: 'POST' });
        const data = await response.json();
        writeLog(`[CONTROL] Simulation response: ${data.message}`, 'system');
        
        // Immediate updates
        updateSystemState();
        runProbes();
    } catch (error) {
        writeLog(`[CONTROL] Simulation command failed: ${error.message}`, 'error');
    }
}

// Run all health check probes
function runProbes() {
    checkProbe('startup', '/health/startup');
    checkProbe('liveness', '/health/liveness');
    checkProbe('readiness', '/health/readiness');
}

// Event loop initialization
writeLog('Initial health monitoring loops started.', 'system');
updateSystemState();
runProbes();
checkExternalSites();

// Poll system state every 1 second (uptime, button configuration)
setInterval(updateSystemState, 1000);

// Poll health checks every 3 seconds (mimics container probe interval)
setInterval(runProbes, 3000);

// Poll external websites status every 5 seconds
setInterval(checkExternalSites, 5000);

// Fetch and render external websites status
async function checkExternalSites() {
    try {
        const response = await fetch('/api/external-services');
        const sites = await response.json();
        const container = document.getElementById('external-sites-list');
        
        container.innerHTML = '';
        
        if (sites.length === 0) {
            container.innerHTML = '<p style="color: var(--text-secondary); grid-column: 1/-1; text-align: center; padding: 2rem;">No external websites registered.</p>';
            return;
        }
        
        sites.forEach(site => {
            const card = document.createElement('div');
            card.className = `site-card site-${site.status}`;
            card.innerHTML = `
                <div class="site-info">
                    <span class="site-title">${site.name}</span>
                    <a href="${site.url}" target="_blank" class="site-link">${site.url.replace(/^https?:\/\//, '')}</a>
                </div>
                <div class="site-status-container">
                    <span class="badge-status">${site.status}</span>
                    <button class="btn-delete" onclick="deleteExternalSite(${site.id})" title="Remove Monitor">&times;</button>
                </div>
            `;
            container.appendChild(card);
        });
    } catch (error) {
        console.error("Error checking external sites:", error);
    }
}

// Add a new external site monitor
async function addExternalSite(event) {
    event.preventDefault();
    const nameInput = document.getElementById('site-name');
    const urlInput = document.getElementById('site-url');
    
    const name = nameInput.value.trim();
    const url = urlInput.value.trim();
    
    if (!name || !url) return;
    
    writeLog(`[EXTERNAL] Registering site monitor: ${name} (${url})`, 'system');
    try {
        const response = await fetch('/api/external-services', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, url })
        });
        const data = await response.json();
        
        if (response.ok) {
            writeLog(`[EXTERNAL] Successfully added monitor for ${name}`, 'info');
            nameInput.value = '';
            urlInput.value = '';
            checkExternalSites();
        } else {
            writeLog(`[EXTERNAL] Failed to add monitor: ${data.message}`, 'error');
        }
    } catch (error) {
        writeLog(`[EXTERNAL] Network error when adding monitor: ${error.message}`, 'error');
    }
}

// Delete an external site monitor
async function deleteExternalSite(idx) {
    writeLog(`[EXTERNAL] Removing site monitor index: ${idx}`, 'system');
    try {
        const response = await fetch(`/api/external-services/${idx}`, {
            method: 'DELETE'
        });
        const data = await response.json();
        
        if (response.ok) {
            writeLog(`[EXTERNAL] Successfully deleted monitor`, 'info');
            checkExternalSites();
        } else {
            writeLog(`[EXTERNAL] Failed to delete monitor: ${data.message}`, 'error');
        }
    } catch (error) {
        writeLog(`[EXTERNAL] Network error when deleting monitor: ${error.message}`, 'error');
    }
}
