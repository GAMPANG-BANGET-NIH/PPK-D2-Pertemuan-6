import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

function parseJavaMajor(javaExe) {
  try {
    const res = spawnSync(javaExe, ['-version'], { encoding: 'utf8' });
    const out = `${res.stderr || ''}\n${res.stdout || ''}`;
    const m = /version "(\d+)(?:\.(\d+))?/.exec(out);
    if (!m) return 0;
    const major = Number(m[1]);
    return major === 1 && m[2] ? Number(m[2]) : major;
  } catch {
    return 0;
  }
}

function findJdk21Home() {
  const roots = [
    process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, 'Programs', 'Eclipse Adoptium') : '',
    'C:\\Program Files\\Eclipse Adoptium',
    'C:\\Program Files\\Java',
    'C:\\Program Files\\Microsoft',
  ].filter(Boolean);

  for (const root of roots) {
    if (!existsSync(root)) continue;
    for (const entry of readdirSync(root, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const home = join(root, entry.name);
      const exe = join(home, 'bin', process.platform === 'win32' ? 'java.exe' : 'java');
      if (existsSync(exe) && parseJavaMajor(exe) >= 21) {
        return home;
      }
    }
  }
  return null;
}

export function resolveJava21Env(baseEnv = process.env) {
  if (parseJavaMajor('java') >= 21) {
    return { ...baseEnv };
  }
  const jdkHome = findJdk21Home();
  if (!jdkHome) {
    throw new Error(
      'Java 21+ tidak ditemukan. Firebase Emulator Suite membutuhkan JDK 21 atau lebih baru.',
    );
  }
  const binDir = join(jdkHome, 'bin');
  const sep = process.platform === 'win32' ? ';' : ':';
  return {
    ...baseEnv,
    JAVA_HOME: jdkHome,
    PATH: `${binDir}${sep}${baseEnv.PATH || ''}`,
  };
}
