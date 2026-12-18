import { spawn } from 'node:child_process';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

const repl = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
const uri = repl.getUri();
console.log('replset ready:', uri);
function runSeed(i) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'src/seeds/seed.ts'], {
      env: { ...process.env, MONGODB_URI: uri, NODE_ENV: 'test' },
      stdio: 'inherit',
    });
    const timer = setTimeout(() => {
      console.error(`seed run ${i} timed out`);
      child.kill();
    }, 60000);
    child.on('exit', (code) => {
      clearTimeout(timer);
      console.log(`--- seed run ${i} exited with ${code} ---`);
      resolve(code ?? 1);
    });
  });
}
try {
  const a = await runSeed(1);
  const b = a === 0 ? await runSeed(2) : a;
  if (a !== 0 || b !== 0) process.exitCode = 1;
} finally {
  await repl.stop();
}
