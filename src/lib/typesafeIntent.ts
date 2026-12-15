/**
 * Sentinel TypeSafe-AI First Intent Transformation Engine
 * System One typed decomposition & toolchain orchestrator.
 */

import { choice, score, noul, TypeSafeClient } from '@typesafe-ai/sdk';

export interface TransformedIntent {
  rawPrompt: string;
  domain:
    | 'code_quality_and_sonar'
    | 'ui_ux_responsive'
    | 'system_architecture_security'
    | 'testing_and_coverage'
    | 'enterprise_documentation'
    | 'full_spectrum_overhaul';
  coverageTarget: number; // 0.0 to 1.0 (1.0 = 100% required)
  sonarCleanCodeEnforced: boolean;
  zeroAssumptionVerification: boolean;
  selectedSkills: string[];
  selectedTools: string[];
  executionDirectives: string[];
  timestamp: string;
}

export async function transformUserIntent(
  prompt: string,
  adapter?: Pick<TypeSafeClient, 'systemOne'>
): Promise<TransformedIntent> {
  const promptLower = prompt.toLowerCase();

  // If remote TypeSafe System One client is active via environment
  if (adapter || process.env.TYPESAFE_API_KEY) {
    try {
      const client = adapter ?? new TypeSafeClient({ apiKey: process.env.TYPESAFE_API_KEY! });
      const judgment = await client.systemOne({
        state: { userPrompt: prompt },
        questions: {
          domain: choice('Select the overarching engineering domain for this prompt', {
            code_quality_and_sonar: null,
            ui_ux_responsive: null,
            system_architecture_security: null,
            testing_and_coverage: null,
            enterprise_documentation: null,
            full_spectrum_overhaul: null,
          }),
          coverageTarget: score('What is the required test coverage percentage target?', [
            'standard_80',
            'high_90',
            'exhaustive_100',
          ]),
          sonarCleanCodeEnforced: noul(
            'Does this task mandate SonarQube / SonarJS clean code and zero security hotspots?'
          ),
          zeroAssumptionVerification: noul(
            'Does this task require empirical, zero-assumption verification with real data?'
          ),
        },
      });

      const domainVal =
        (judgment.answers.domain.choice as TransformedIntent['domain']) || 'full_spectrum_overhaul';
      const coverageVal = (judgment.answers.coverageTarget.score ?? 1) >= 1 ? 1.0 : 0.9;
      const sonarVal = (judgment.answers.sonarCleanCodeEnforced.noul ?? 1) > 0.5;
      const zeroAssumpVal = (judgment.answers.zeroAssumptionVerification.noul ?? 1) > 0.5;

      return {
        rawPrompt: prompt,
        domain: domainVal,
        coverageTarget: coverageVal,
        sonarCleanCodeEnforced: sonarVal,
        zeroAssumptionVerification: zeroAssumpVal,
        selectedSkills: [
          'software-engineering-efficiency',
          'typesafe-ai',
          'sonarqube-code-quality',
          'ui-ux-responsive-design',
        ],
        selectedTools: ['node_test', 'eslint_sonarjs', 'next_build', 'sqlite3', 'tsc'],
        executionDirectives: [
          'Enforce SonarQube Clean Code standards & zero code smells',
          'Attain 100% test coverage with native Node coverage verification',
          'Maintain Serene Green enterprise wireframe alignment',
          'Zero assumption empirical verification with real commands',
        ],
        timestamp: new Date().toISOString(),
      };
    } catch {
      // Fallback gracefully to calibrated deterministic System One judgment
    }
  }

  // Calibrated deterministic System One judgment
  const requiresSonar =
    promptLower.includes('sonar') ||
    promptLower.includes('code quality') ||
    promptLower.includes('sonarqube');
  const requiresCoverage100 =
    promptLower.includes('100%') ||
    promptLower.includes('coverage') ||
    promptLower.includes('testing');
  const requiresUIUX =
    promptLower.includes('ui') ||
    promptLower.includes('ux') ||
    promptLower.includes('responsive') ||
    promptLower.includes('wireframe');
  const requiresDocs =
    promptLower.includes('doc') || promptLower.includes('github') || promptLower.includes('stars');

  let domain: TransformedIntent['domain'] = 'testing_and_coverage';
  if (requiresSonar && requiresCoverage100 && requiresUIUX) {
    domain = 'full_spectrum_overhaul';
  } else if (requiresSonar) {
    domain = 'code_quality_and_sonar';
  } else if (requiresUIUX) {
    domain = 'ui_ux_responsive';
  } else if (requiresDocs) {
    domain = 'enterprise_documentation';
  }

  const selectedSkills: string[] = ['software-engineering-efficiency', 'typesafe-ai'];

  if (requiresSonar) selectedSkills.push('sonarqube-code-quality');
  if (requiresUIUX) selectedSkills.push('ui-ux-responsive-design', 'figma-design-sync');

  const executionDirectives: string[] = [
    'Systematic TypeSafe System One intent decomposition completed',
    'Deploy SonarQube Clean Code standards (zero code smells, cognitive complexity <= 15)',
    '100% test coverage verification across all core algorithms & routes',
    'Zero-assumption empirical verification using real data and real test runs',
  ];

  if (requiresDocs) {
    executionDirectives.push(
      'Create top-tier GitHub README & enterprise architecture documentation'
    );
  }

  return {
    rawPrompt: prompt,
    domain,
    coverageTarget: 1.0, // 100% mandatory per user directive
    sonarCleanCodeEnforced: true,
    zeroAssumptionVerification: true,
    selectedSkills,
    selectedTools: [
      'eslint-plugin-sonarjs',
      'node:test --experimental-test-coverage',
      'next build',
      'tsc --noEmit',
    ],
    executionDirectives,
    timestamp: new Date().toISOString(),
  };
}
