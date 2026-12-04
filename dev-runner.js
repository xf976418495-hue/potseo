import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const children = [];

function runProcess(name, command, args, cwd, colorCode) {
  console.log(`[System] Starting ${name}...`);
  
  // On Windows, running npm requires executing it inside a shell
  const child = spawn(command, args, {
    cwd: cwd,
    shell: true,
    env: { ...process.env, NODE_ENV: 'development', FORCE_COLOR: 'true' }
  });

  children.push({ name, process: child });

  const prefix = `\x1b[${colorCode}m[${name}]\x1b[0m`;

  child.stdout.on('data', (data) => {
    const lines = data.toString().trim().split('\n');
    lines.forEach(line => {
      if (line.trim()) console.log(`${prefix} ${line}`);
    });
  });

  child.stderr.on('data', (data) => {
    const lines = data.toString().trim().split('\n');
    lines.forEach(line => {
      if (line.trim()) console.error(`${prefix} \x1b[31m${line}\x1b[0m`);
    });
  });

  child.on('close', (code) => {
    console.log(`[System] ${name} process exited with code ${code}`);
    cleanupAndExit();
  });
}

function cleanupAndExit() {
  console.log('[System] Cleaning up child processes...');
  children.forEach(({ name, process: child }) => {
    if (child.pid && !child.killed) {
      console.log(`[System] Terminating ${name} (PID: ${child.pid})...`);
      // Windows taskkill helper to kill process tree
      if (process.platform === 'win32') {
        spawn('taskkill', ['/pid', child.pid, '/f', '/t'], { shell: true });
      } else {
        child.kill('SIGTERM');
      }
    }
  });
  process.exit();
}

// Handle exit signals
process.on('SIGINT', cleanupAndExit);
process.on('SIGTERM', cleanupAndExit);
process.on('exit', cleanupAndExit);

// Start processes
const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';

// 1. Root API Server & Proxy (Port 3000 - also serves /seo-planner/, /health-check/, /gsc-boost/ and redirects /copilot/ -> /writer/)
runProcess('PortalServer', 'node', ['server.js'], __dirname, '36'); // Cyan

// 2. Unified SEO Writer & GSC Hub (Port 5173)
runProcess('WriterPWA', npmCmd, ['run', 'dev'], path.join(__dirname, 'seo-writer-pwa'), '32'); // Green

// 4. Media Compressor (Port 5175)
runProcess('MediaCompressor', npmCmd, ['run', 'dev'], path.join(__dirname, 'media-compressor'), '33'); // Yellow

// 7. AI Prompt Extractor & Optimizer (Port 5178)
runProcess('PromptExtractor', npmCmd, ['run', 'dev'], path.join(__dirname, 'prompt-extractor'), '37'); // White/Gray


