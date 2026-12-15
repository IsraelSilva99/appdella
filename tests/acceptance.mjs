import { spawnSync } from 'node:child_process';
const result = spawnSync(process.execPath, ['--import', 'tsx', 'tests/acceptance-runner.mjs'], { stdio: 'inherit' });
process.exit(result.status ?? 1);
