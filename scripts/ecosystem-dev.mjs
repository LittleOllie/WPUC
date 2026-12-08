#!/usr/bin/env node
/**
 * Little Ollie local ecosystem — start or verify dev services without duplicates.
 * Does not run migrations, backups, or docker compose down -v.
 */
import { spawn } from 'node:child_process';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const LABS_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const WORLD_ROOT = process.env.LO_WORLD_ROOT
  ?? '/Users/kirstanearl/LOCC - GENESIS/holder-app';

const services = {
  labs: { port: 5199, label: 'Little Ollie Labs' },
  founderHq: { port: 5201, label: 'Founder HQ' },
  chapters: { port: 5202, label: 'Little Ollie Chapters' },
  world: { port: 5173, label: 'Little Ollie World' },
  api: { port: 8787, label: 'Founder API' },
};

function listen(port) {
  return new Promise((resolve) => {
    const socket = net.connect(port, '127.0.0.1');
    socket.once('connect', () => {
      socket.end();
      resolve(true);
    });
    socket.once('error', () => {
      socket.destroy();
      resolve(false);
    });
  });
}

function spawnDetached(command, args, cwd, env = {}) {
  const child = spawn(command, args, {
    cwd,
    env: { ...process.env, ...env },
    stdio: 'ignore',
    detached: true,
  });
  child.unref();
  return child.pid;
}

async function waitFor(port, ms = 90_000) {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    if (await listen(port)) return true;
    await new Promise((r) => setTimeout(r, 400));
  }
  return false;
}

async function probeHttp(port, path, expect) {
  try {
    const response = await fetch(`http://127.0.0.1:${port}${path}`, { signal: AbortSignal.timeout(1500) });
    if (!response.ok) return false;
    const text = await response.text();
    return expect.every((needle) => text.includes(needle));
  } catch {
    return false;
  }
}

async function portLooksLikeLittleOllie(port, key) {
  if (!(await listen(port))) return false;
  if (key === 'api') {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(1500) });
      const body = await response.json();
      return body?.ok === true;
    } catch {
      return false;
    }
  }
  if (key === 'world') return probeHttp(port, '/', ['Little Ollie Genesis']);
  if (key === 'founderHq') return probeHttp(port, '/', ['Little Ollie Founder HQ']);
  if (key === 'chapters') return probeHttp(port, '/', ['Little Ollie Chapters']);
  if (key === 'labs') return probeHttp(port, '/', ['Little Ollie Labs']);
  return true;
}

async function ensurePostgres() {
  const up = spawn('docker', ['compose', '--env-file', '/dev/null', 'up', '-d'], { cwd: WORLD_ROOT, stdio: 'inherit' });
  const code = await new Promise((resolve) => up.on('exit', (c) => resolve(c ?? 1)));
  if (code !== 0) {
    console.error('PostgreSQL did not start. Check Docker Desktop, then run: docker compose up -d');
    process.exit(1);
  }
}

async function main() {
  console.log('LITTLE OLLIE — LOCAL ECOSYSTEM\n');

  if (!(await listen(services.api.port)) && !(await listen(services.world.port))) {
    await ensurePostgres();
  } else {
    console.log('Founder stack already listening — skipping docker compose up.');
  }

  if (!(await portLooksLikeLittleOllie(services.api.port, 'api')) || !(await portLooksLikeLittleOllie(services.world.port, 'world'))) {
    if (await listen(services.api.port) && !(await portLooksLikeLittleOllie(services.api.port, 'api'))) {
      console.error(`Port ${services.api.port} is in use by another process. Stop it before starting the Founder API.`);
      process.exit(1);
    }
    if (await listen(services.world.port) && !(await portLooksLikeLittleOllie(services.world.port, 'world'))) {
      console.error(`Port ${services.world.port} is in use by another process. Stop it before starting Little Ollie World.`);
      process.exit(1);
    }
    console.log('Starting Founder API + World (npm run founder:dev)…');
    spawnDetached('npm', ['run', 'founder:dev'], WORLD_ROOT, {
      FOUNDER_NO_OPEN: '1',
      CI: '1',
    });
    const ready = (await waitFor(services.api.port)) && (await waitFor(services.world.port));
    if (!ready) {
      console.error('Founder API or World did not become ready in time.');
      process.exit(1);
    }
  } else {
    console.log(`✓ ${services.world.label} + ${services.api.label} already running`);
  }

  if (!(await portLooksLikeLittleOllie(services.labs.port, 'labs'))) {
    if (await listen(services.labs.port)) {
      console.error(`Port ${services.labs.port} is in use by another process. Stop it before starting Little Ollie Labs.`);
      process.exit(1);
    }
    console.log('Starting Little Ollie Labs (serve :5199)…');
    spawnDetached('npx', ['--yes', 'serve', '-l', '5199', '.'], LABS_ROOT);
    if (!(await waitFor(services.labs.port))) {
      console.error('Labs site did not start on 5199.');
      process.exit(1);
    }
  } else {
    console.log(`✓ ${services.labs.label} already running`);
  }

  if (!(await portLooksLikeLittleOllie(services.founderHq.port, 'founderHq'))) {
    if (await listen(services.founderHq.port)) {
      console.error(`Port ${services.founderHq.port} is in use by another process. Stop it before starting Founder HQ.`);
      process.exit(1);
    }
    console.log('Starting Founder HQ (founder-admin :5201)…');
    spawnDetached('npm', ['run', 'dev'], join(LABS_ROOT, 'founder-admin'));
    if (!(await waitFor(services.founderHq.port))) {
      console.error('Founder HQ did not start on 5201.');
      process.exit(1);
    }
  } else {
    console.log(`✓ ${services.founderHq.label} already running`);
  }

  if (!(await portLooksLikeLittleOllie(services.chapters.port, 'chapters'))) {
    if (await listen(services.chapters.port)) {
      console.error(`Port ${services.chapters.port} is in use by another process. Stop it before starting Little Ollie Chapters.`);
      process.exit(1);
    }
    console.log('Starting Little Ollie Chapters (chapters :5202)…');
    spawnDetached('npm', ['run', 'dev'], join(LABS_ROOT, 'chapters'));
    if (!(await waitFor(services.chapters.port))) {
      console.error('Little Ollie Chapters did not start on 5202.');
      process.exit(1);
    }
  } else {
    console.log(`✓ ${services.chapters.label} already running`);
  }

  console.log(`
Ready:
  Labs:        http://127.0.0.1:5199/
  Founder HQ:  http://127.0.0.1:5201/
  Chapters:    http://127.0.0.1:5202/
  World:       http://127.0.0.1:5173/
  Genesis Admin: http://127.0.0.1:5173/admin/founders
  Founder API: http://127.0.0.1:8787/

Stop: close the terminal tasks or use Activity Monitor on the node processes for each port.
`);
}

await main();