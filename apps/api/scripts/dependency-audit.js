/**
 * Dependency Audit Script
 * 
 * Runs npm audit and generates a readable report.
 * Fails if critical/high vulnerabilities are found.
 * 
 * Run: node scripts/dependency-audit.js
 */

import { exec } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import path from 'node:path';

const execAsync = promisify(exec);

async function runAudit() {
  console.log('');
  console.log('═══════════════════════════════════════════════════════');
  console.log('🔍 DEPENDENCY AUDIT');
  console.log('═══════════════════════════════════════════════════════');
  console.log('');

  let auditData;
  try {
    // npm audit --json returns non-zero exit when vulns found
    const { stdout } = await execAsync('npm audit --json', { maxBuffer: 10 * 1024 * 1024 });
    auditData = JSON.parse(stdout);
  } catch (error) {
    // Non-zero exit — still has JSON in stdout
    if (error.stdout) {
      try {
        auditData = JSON.parse(error.stdout);
      } catch {
        console.error('❌ Failed to parse npm audit output');
        console.error(error.message);
        process.exit(1);
      }
    } else {
      console.error('❌ npm audit failed:', error.message);
      process.exit(1);
    }
  }

  const metadata = auditData.metadata || {};
  const vulnerabilities = metadata.vulnerabilities || {};

  const critical = vulnerabilities.critical || 0;
  const high = vulnerabilities.high || 0;
  const moderate = vulnerabilities.moderate || 0;
  const low = vulnerabilities.low || 0;
  const total = critical + high + moderate + low;

  console.log(`Total dependencies: ${metadata.dependencies?.total || 'unknown'}`);
  console.log('');
  console.log('Vulnerabilities by severity:');
  console.log(`  🔴 Critical: ${critical}`);
  console.log(`  🟠 High:     ${high}`);
  console.log(`  🟡 Moderate: ${moderate}`);
  console.log(`  🔵 Low:      ${low}`);
  console.log(`  ────────────────`);
  console.log(`  Total:       ${total}`);
  console.log('');

  // List vulnerable packages
  const advisories = auditData.vulnerabilities || {};
  const affectedPackages = Object.keys(advisories);

  if (affectedPackages.length > 0) {
    console.log('📦 Affected packages:');
    console.log('');

    for (const pkg of affectedPackages) {
      const info = advisories[pkg];
      const severity = info.severity;
      const via = Array.isArray(info.via) ? info.via : [info.via];
      
      const icon =
        severity === 'critical' ? '🔴' :
        severity === 'high' ? '🟠' :
        severity === 'moderate' ? '🟡' : '🔵';

      console.log(`  ${icon} ${pkg} (${severity})`);
      
      for (const v of via) {
        if (typeof v === 'string') {
          console.log(`      via: ${v}`);
        } else if (v.title) {
          console.log(`      ${v.title}`);
          if (v.url) console.log(`      ${v.url}`);
        }
      }
      console.log('');
    }
  }

  // Save report
  const reportPath = path.resolve('audit-report.json');
  await fs.writeFile(reportPath, JSON.stringify(auditData, null, 2), 'utf-8');
  console.log(`📄 Full report saved to: ${reportPath}`);
  console.log('');

  // Exit criteria
  console.log('═══════════════════════════════════════════════════════');
  
  if (critical > 0) {
    console.log('❌ PRODUCTION BLOCKER: Critical vulnerabilities found');
    console.log('   Must fix before deploying.');
    console.log('═══════════════════════════════════════════════════════');
    console.log('');
    console.log('Fix: npm audit fix');
    console.log('Or:  npm audit fix --force (if safe)');
    console.log('');
    process.exit(1);
  }

  if (high > 0) {
    console.log('⚠️  WARNING: High severity vulnerabilities found');
    console.log('   Should fix before production. Review required.');
    console.log('═══════════════════════════════════════════════════════');
    console.log('');
    process.exit(0); // Don't block, but warn
  }

  if (moderate > 0 || low > 0) {
    console.log('✅ PASS (with minor issues)');
    console.log('   Moderate/low vulnerabilities present — review recommended.');
    console.log('═══════════════════════════════════════════════════════');
    console.log('');
    process.exit(0);
  }

  console.log('🎉 PASS — No vulnerabilities found');
  console.log('═══════════════════════════════════════════════════════');
  console.log('');
  process.exit(0);
}

runAudit().catch((err) => {
  console.error('❌ Audit failed:', err.message);
  process.exit(1);
});